import { useState } from 'react';

import type { LibraryLayout } from '@/settings/settings';
import { useColors } from '@/theme/theme';

import { IconButton } from './IconButton';
import { OptionSheet, type Option } from './OptionSheet';

const LAYOUTS: (Option<LibraryLayout> & { icon: LibraryLayout })[] = [
  { value: 'grid', label: 'Grid', icon: 'grid' },
  { value: 'large', label: 'Large', icon: 'large' },
  { value: 'list', label: 'List', icon: 'list' },
];

type Props<T extends LibraryLayout> = {
  value: T;
  onChange: (v: T) => void;
  /** Leave this one out. */
  without?: Exclude<LibraryLayout, T>;
};

/** Shows how the library is laid out; pressing it offers the others. */
export function LayoutMenu<T extends LibraryLayout>({ value, onChange, without }: Props<T>) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const { icon, label } = LAYOUTS.find((o) => o.value === value) ?? LAYOUTS[0];
  return (
    <>
      <IconButton
        icon={icon}
        label={`Layout: ${label.toLowerCase()}. Change`}
        onPress={() => setOpen(true)}
        color={c.textMuted}
      />
      {open && (
        <OptionSheet
          title="Layout"
          value={value}
          options={LAYOUTS.filter((o) => o.value !== without) as Option<T>[]}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
