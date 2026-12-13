import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdvancedOptions } from './AdvancedOptions';

jest.mock('./VectorStorePicker', () => ({
  VectorStorePicker: () => <div>Knowledge picker</div>,
}));
jest.mock('./SkillPicker', () => ({
  SkillPicker: () => <div>Skill picker</div>,
}));

function renderOptions(overrides: Partial<React.ComponentProps<typeof AdvancedOptions>> = {}) {
  const props: React.ComponentProps<typeof AdvancedOptions> = {
    vectorStoreIds: [],
    onVectorStoreIdsChange: jest.fn(),
    defaultVectorStoreIds: null,
    skillId: '',
    skills: [],
    onSkillChange: jest.fn(),
    settingsCustomized: false,
    onOpenSettings: jest.fn(),
    ...overrides,
  };
  render(<AdvancedOptions {...props} />);
  return props;
}

describe('AdvancedOptions', () => {
  it('groups knowledge, skill and response settings in one popover', () => {
    renderOptions();

    fireEvent.click(screen.getByRole('button', { name: 'Advanced options' }));

    expect(screen.getByRole('heading', { name: 'Advanced options' })).toBeTruthy();
    expect(screen.getByText('Knowledge picker')).toBeTruthy();
    expect(screen.getByText('Skill picker')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Response settings' })).toBeTruthy();
  });

  it('closes the popover before opening response settings', async () => {
    const props = renderOptions();
    const trigger = screen.getByRole('button', { name: 'Advanced options' });

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Response settings' }));

    expect(props.onOpenSettings).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'));
  });

  it('marks the group as customized by a knowledge base, skill or response setting', () => {
    const { rerender } = render(
      <AdvancedOptions
        vectorStoreIds={[]}
        onVectorStoreIdsChange={jest.fn()}
        defaultVectorStoreIds={null}
        skillId=""
        skills={[]}
        onSkillChange={jest.fn()}
        settingsCustomized={false}
        onOpenSettings={jest.fn()}
      />,
    );
    expect(document.querySelector('.MuiBadge-invisible')).toBeTruthy();

    rerender(
      <AdvancedOptions
        vectorStoreIds={['vs-1']}
        onVectorStoreIdsChange={jest.fn()}
        defaultVectorStoreIds={null}
        skillId=""
        skills={[]}
        onSkillChange={jest.fn()}
        settingsCustomized={false}
        onOpenSettings={jest.fn()}
      />,
    );
    expect(document.querySelector('.MuiBadge-invisible')).toBeNull();
  });
});
