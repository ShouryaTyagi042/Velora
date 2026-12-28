// Package jobs tracks background work the API can report on: scans, extraction rounds,
// preview and shorts generation, cleanup. Jobs run in-process (ADR 010: no queue — one box, one
// process; a restart re-derives pending work from the database, so nothing is lost).
package jobs

import (
	"context"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"sync/atomic"
	"time"
)

type Status string

const (
	Running  Status = "running"
	Done     Status = "done"
	Failed   Status = "failed"
	Canceled Status = "canceled"
)

// Job is one unit of tracked work. Progress counters are atomic: workers bump them without
// taking the registry lock, and a poller reads a consistent-enough snapshot.
type Job struct {
	ID        string
	Kind      string
	StartedAt time.Time

	done, total atomic.Int64

	mu       sync.Mutex
	status   Status
	finished time.Time
	err      string
	result   any
}

// SetTotal / Add report progress ("12 of 40").
func (j *Job) SetTotal(n int) { j.total.Store(int64(n)) }
func (j *Job) Add(n int)      { j.done.Add(int64(n)) }

// Finish records the outcome; a context error counts as canceled, not failed.
func (j *Job) Finish(result any, err error) {
	j.mu.Lock()
	defer j.mu.Unlock()
	j.finished = time.Now().UTC()
	j.result = result
	switch {
	case err == nil:
		j.status = Done
	case err == context.Canceled || err == context.DeadlineExceeded:
		j.status = Canceled
		j.err = err.Error()
	default:
		j.status = Failed
		j.err = err.Error()
	}
}

// Snapshot is the JSON view of a job.
type Snapshot struct {
	ID         string     `json:"id"`
	Kind       string     `json:"kind"`
	Status     Status     `json:"status"`
	Done       int64      `json:"done"`
	Total      int64      `json:"total"`
	StartedAt  time.Time  `json:"startedAt"`
	FinishedAt *time.Time `json:"finishedAt,omitempty"`
	Error      string     `json:"error,omitempty"`
	Result     any        `json:"result,omitempty"`
}

func (j *Job) Snapshot() Snapshot {
	j.mu.Lock()
	defer j.mu.Unlock()
	s := Snapshot{ID: j.ID, Kind: j.Kind, Status: j.status, Done: j.done.Load(), Total: j.total.Load(),
		StartedAt: j.StartedAt, Error: j.err, Result: j.result}
	if !j.finished.IsZero() {
		f := j.finished
		s.FinishedAt = &f
	}
	return s
}

func (j *Job) running() bool {
	j.mu.Lock()
	defer j.mu.Unlock()
	return j.status == Running
}

// Registry owns running jobs and remembers recent ones.
type Registry struct {
	ctx  context.Context
	keep int

	mu   sync.Mutex
	seq  int64
	jobs []*Job // oldest first, trimmed to keep finished ones
	wg   sync.WaitGroup
}

// New returns a registry whose jobs run under ctx: cancel it to stop them, then Wait.
func New(ctx context.Context) *Registry {
	return &Registry{ctx: ctx, keep: 50}
}

func (r *Registry) newJob(kind string) *Job {
	r.seq++
	j := &Job{ID: fmt.Sprintf("%s-%d", kind, r.seq), Kind: kind, StartedAt: time.Now().UTC(), status: Running}
	r.jobs = append(r.jobs, j)
	if len(r.jobs) > r.keep {
		// Drop the oldest finished jobs; running ones are never forgotten.
		kept := r.jobs[:0]
		extra := len(r.jobs) - r.keep
		for _, old := range r.jobs {
			if extra > 0 && !old.running() {
				extra--
				continue
			}
			kept = append(kept, old)
		}
		r.jobs = kept
	}
	return j
}

// Track registers work the caller runs itself (an extraction round); call Finish on it.
func (r *Registry) Track(kind string) *Job {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.newJob(kind)
}

// StartOnce runs fn in a goroutine as a job of this kind — unless one is already running, in
// which case it returns that one (two scans at once would only race each other).
func (r *Registry) StartOnce(kind string, fn func(ctx context.Context, j *Job) (any, error)) (job *Job, started bool) {
	r.mu.Lock()
	for _, j := range slices.Backward(r.jobs) {
		if j.Kind == kind && j.running() {
			r.mu.Unlock()
			return j, false
		}
	}
	j := r.newJob(kind)
	r.wg.Add(1)
	r.mu.Unlock()

	go func() {
		defer r.wg.Done()
		defer func() {
			if v := recover(); v != nil {
				slog.Error("job panicked", "job", j.ID, "value", v)
				j.Finish(nil, fmt.Errorf("panic: %v", v))
			}
		}()
		res, err := fn(r.ctx, j)
		j.Finish(res, err)
		if err != nil && j.Snapshot().Status == Failed {
			slog.Error("job failed", "job", j.ID, "err", err)
		}
	}()
	return j, true
}

func (r *Registry) Get(id string) (Snapshot, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, j := range r.jobs {
		if j.ID == id {
			return j.Snapshot(), true
		}
	}
	return Snapshot{}, false
}

// List returns recent jobs, newest first.
func (r *Registry) List() []Snapshot {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := make([]Snapshot, 0, len(r.jobs))
	for _, j := range slices.Backward(r.jobs) {
		out = append(out, j.Snapshot())
	}
	return out
}

// Running counts running jobs (for /metrics).
func (r *Registry) Running() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	n := 0
	for _, j := range r.jobs {
		if j.running() {
			n++
		}
	}
	return n
}

// Wait blocks until every StartOnce goroutine has returned (after the context is cancelled).
func (r *Registry) Wait() { r.wg.Wait() }
