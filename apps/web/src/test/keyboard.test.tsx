import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Tabs } from '@/components/ui/Tabs';

const flush = () => act(() => new Promise((r) => requestAnimationFrame(() => r(null))));

function TabsHarness() {
  const [v, setV] = useState<'a' | 'b' | 'c'>('a');
  return <Tabs label="Filter" value={v} onChange={setV} tabs={[{ value: 'a', label: 'Upcoming' }, { value: 'b', label: 'Completed' }, { value: 'c', label: 'All' }]} />;
}

describe('tab strip keyboard model', () => {
  it('moves selection and focus together with arrows, Home and End', async () => {
    const user = userEvent.setup();
    render(<TabsHarness />);
    const first = screen.getByRole('tab', { name: 'Upcoming' });
    expect(first).toHaveAttribute('tabindex', '0');
    first.focus();
    await user.keyboard('{ArrowRight}');
    await flush();
    expect(screen.getByRole('tab', { name: 'Completed' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Completed' })).toHaveFocus();
    await user.keyboard('{End}');
    await flush();
    expect(screen.getByRole('tab', { name: 'All' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    await flush();
    expect(screen.getByRole('tab', { name: 'Upcoming' })).toHaveFocus();
    expect(screen.getAllByRole('tab').filter((t) => t.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});
