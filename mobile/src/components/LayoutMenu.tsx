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

type Props = { value: LibraryLayout; onChange: (v: LibraryLayout) => void; color?: string };

/** Shows how the library is laid out; pressing it offers the others. */
export function LayoutMenu({ value, onChange, color }: Props) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const { icon, label } = LAYOUTS.find((o) => o.value === value) ?? LAYOUTS[0];
  return (
    <>
      <IconButton
        icon={icon}
        label={`Layout: ${label.toLowerCase()}. Change`}
        onPress={() => setOpen(true)}
        color={color ?? c.textMuted}
      />
      {open && (
        <OptionSheet
          title="Layout"
          value={value}
          options={LAYOUTS}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
