import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Listbox } from '@/components/ui/Listbox';

const OPTIONS = [
  { value: '', label: 'All vacancies' },
  { value: 'a', label: 'Android Developer' },
  { value: 'b', label: 'Backend Engineer' },
  { value: 'd', label: 'Data Analyst' },
];

function Harness() {
  const [v, setV] = useState('');
  return (
    <>
      <Listbox ariaLabel="Vacancy" value={v} onChange={setV} options={OPTIONS} />
      <output data-testid="value">{v}</output>
    </>
  );
}

describe('Listbox (select-only combobox, never a native select)', () => {
  it('announces its value and opens with the keyboard', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('combobox', { name: 'Vacancy' });
    expect(trigger).toHaveTextContent('All vacancies');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toHaveFocus();
  });

  it('moves with arrows, Home and End, and chooses with Enter', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    screen.getByRole('combobox').focus();
    await user.keyboard('{Enter}');
    const list = screen.getByRole('listbox');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(list.getAttribute('aria-activedescendant')).toMatch(/-2$/);
    await user.keyboard('{End}');
    expect(list.getAttribute('aria-activedescendant')).toMatch(/-3$/);
    await user.keyboard('{Home}{ArrowDown}{Enter}');
    expect(screen.getByTestId('value')).toHaveTextContent('a');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveFocus();
  });

  it('closes on Escape without changing the value', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    screen.getByRole('combobox').focus();
    await user.keyboard('{ArrowDown}{ArrowDown}{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('value')).toHaveTextContent('');
  });

  it('supports typeahead and pointer selection', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    screen.getByRole('combobox').focus();
    await user.keyboard('d');
    expect(screen.getByTestId('value')).toHaveTextContent('d');
    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'Backend Engineer' }));
    expect(screen.getByTestId('value')).toHaveTextContent('b');
  });
});
