import { fireEvent, render, screen } from '@testing-library/react-native';

import { EditSheet } from '@/features/rayhanah/components/EditSheet';
import { EndSheet } from '@/features/rayhanah/components/EndSheet';
import { GhuslSheet } from '@/features/rayhanah/components/GhuslSheet';
import { PastSheet } from '@/features/rayhanah/components/PastSheet';
import { RayhanahSettings } from '@/features/rayhanah/components/RayhanahSettings';
import { StartSheet } from '@/features/rayhanah/components/StartSheet';
import { STATES } from '@/features/rayhanah/dev/fixtures';
import type { CycleActive, CycleRecord } from '@/features/rayhanah/types';

// P8-05 to P8-07: the sheets. Nothing can be saved before every question is answered.

let mockDiscreet = false;
jest.mock('@/features/rayhanah/hooks/useRayhanahExcuse', () => ({
  useDiscreet: () => mockDiscreet,
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const { record, today } = STATES.start;

describe('start', () => {
  const open = async (r: CycleRecord, over: { date?: string; fastOpen?: boolean } = {}) => {
    const onBegin = jest.fn();
    await render(
      <StartSheet
        visible
        onClose={jest.fn()}
        record={r}
        today={today}
        date={over.date ?? today}
        onDate={jest.fn()}
        fastOpen={!!over.fastOpen}
        onBegin={onBegin}
      />
    );
    return onBegin;
  };

  it('Ḥanafī: asks whether she had prayed, and no more', async () => {
    const onBegin = await open(record);
    await press('start-dhuhr');
    await press('start-begin');
    expect(onBegin).not.toHaveBeenCalled();
    await press('start-prayed-no');
    expect(screen.queryByTestId('start-enough-yes')).toBeNull();
    await press('start-begin');
    expect(onBegin.mock.calls[0]).toEqual([
      expect.objectContaining({
        date: today,
        type: 'hayd',
        startMark: expect.objectContaining({ slot: 'dhuhr', prayed: false }),
      }),
      null,
    ]);
    expect(onBegin.mock.calls[0][0]).not.toHaveProperty('madhab');
  });

  it('majority: also asks about the time that had passed', async () => {
    const onBegin = await open(STATES['start-majority'].record);
    await press('start-asr');
    await press('start-prayed-no');
    await press('start-begin');
    expect(onBegin).not.toHaveBeenCalled();
    await press('start-enough-yes');
    await press('start-begin');
    expect(onBegin.mock.calls[0][0].startMark).toEqual({
      slot: 'asr',
      prayed: false,
      enough: true,
    });
  });

  it('after Maghrib on a day with an open fast: asks whether she completed it', async () => {
    const onBegin = await open(record, { fastOpen: true });
    await press('start-dhuhr');
    expect(screen.queryByTestId('kept-fast-yes')).toBeNull();
    await press('start-maghrib');
    await press('start-prayed-yes');
    await press('start-begin');
    expect(onBegin).not.toHaveBeenCalled();
    await press('kept-fast-yes');
    await press('start-begin');
    expect(onBegin.mock.calls[0][1]).toBe(true);
  });

  it('never asked for her school: asks first, and sends it with the start', async () => {
    const onBegin = await open(STATES['first-visit'].record);
    expect(screen.queryByTestId('start-fajr')).toBeNull();
    await press('school-majority');
    await press('school-continue');
    await press('start-morning');
    await press('start-begin');
    expect(onBegin.mock.calls[0][0].madhab).toBe('majority');
  });

  it('a day inside a period already noted cannot be a start', async () => {
    const onBegin = await open(record, { date: '2027-01-23' });
    expect(screen.getByTestId('start-clash')).toBeTruthy();
    await press('start-morning');
    await press('start-begin');
    expect(onBegin).not.toHaveBeenCalled();
  });
});

describe('end', () => {
  const s = STATES.end;
  const open = async (active: CycleActive | null, onSchool?: jest.Mock) => {
    const onEnd = jest.fn();
    await render(
      <EndSheet
        visible
        onClose={jest.fn()}
        active={active}
        school="hanafi"
        schoolChosen={!onSchool}
        onSchool={onSchool ?? jest.fn()}
        today={s.today}
        onEnd={onEnd}
      />
    );
    return onEnd;
  };

  it('asks before or after which prayer it stopped', async () => {
    const onEnd = await open(s.record.active);
    await press('end-save');
    expect(onEnd).not.toHaveBeenCalled();
    await press('end-asr');
    expect(screen.getByText(/ghusl, dress and begin Asr/)).toBeTruthy();
    await press('end-enough-no');
    await press('end-save');
    expect(onEnd).toHaveBeenCalledWith({ date: s.today, endMark: { slot: 'asr', enough: false } });
  });

  it('never asked for her school: asks first, with the majority position chosen', async () => {
    const onSchool = jest.fn();
    await open(s.record.active, onSchool);
    expect(screen.queryByTestId('end-save')).toBeNull();
    expect(onSchool).not.toHaveBeenCalled();
    await press('school-continue');
    expect(onSchool).toHaveBeenCalledWith('majority');
  });

  it('after her last excused day it asks nothing: every prayer is owed anyway', async () => {
    const onEnd = await open(STATES.open.record.active);
    expect(screen.queryByTestId('end-asr')).toBeNull();
    await press('end-save');
    expect(onEnd).toHaveBeenCalledWith({ date: s.today });
  });
});

describe('correct and delete', () => {
  const open = async (over: { log?: CycleRecord['logs'][number]; r?: CycleRecord } = {}) => {
    const on = { onSave: jest.fn(), onDelete: jest.fn(), onClose: jest.fn(), onSchool: jest.fn() };
    const log = over.log ?? {
      ...record.logs[0]!,
      endMark: { slot: 'asr' as const, enough: false },
    };
    await render(
      <EditSheet record={over.r ?? record} log={log} today={today} busy={false} {...on} />
    );
    return on;
  };

  it('a moved first day needs a new answer', async () => {
    const on = await open();
    await press('edit-save');
    expect(on.onSave).not.toHaveBeenCalled();
    await press('edit-start');
    await press('edit-start-2027-01-18');
    await press('edit-save');
    expect(on.onSave).not.toHaveBeenCalled();
    await press('start-morning');
    await press('edit-save');
    expect(on.onSave).toHaveBeenCalledWith({
      startDate: '2027-01-18',
      endDate: '2027-01-23',
      startMark: { slot: 'morning' },
    });
  });

  it('never asked for her school: a moved day asks for it before anything about the day', async () => {
    const on = await open({ r: { ...record, schoolChosen: false } });
    await press('edit-start');
    await press('edit-start-2027-01-18');
    expect(screen.queryByTestId('start-morning')).toBeNull();
    await press('school-hanafi');
    await press('school-continue');
    expect(on.onSchool).toHaveBeenCalledWith('hanafi');
    await press('edit-save');
    expect(on.onSave).not.toHaveBeenCalled();
  });

  it('without its end date it is opened again', async () => {
    const on = await open();
    await press('edit-clear');
    await press('edit-save');
    expect(on.onSave).toHaveBeenCalledWith({ startDate: '2027-01-17', endDate: null });
  });

  it('is deleted only after a second yes', async () => {
    const on = await open();
    await press('edit-delete');
    expect(on.onDelete).not.toHaveBeenCalled();
    expect(screen.getByText('17 – 23 Jan')).toBeTruthy();
    await press('delete-yes');
    expect(on.onDelete).toHaveBeenCalled();
  });
});

it('a past period: another date clears the answer that belonged to the old one', async () => {
  const onAdd = jest.fn();
  await render(
    <PastSheet visible onClose={jest.fn()} record={record} today={today} onAdd={onAdd} />
  );
  await press('past-start');
  await press('past-start-2027-02-01');
  await press('start-forgotten');
  await press('past-end');
  await press('past-end-2027-02-05');
  await press('end-forgotten');
  await press('past-start');
  await press('past-start-2027-02-02');
  await press('past-add');
  expect(onAdd).not.toHaveBeenCalled();
  await press('start-forgotten');
  await press('past-add');
  expect(onAdd).toHaveBeenCalledWith({
    startDate: '2027-02-02',
    endDate: '2027-02-05',
    type: 'hayd',
    today,
  });
});

it('ghusl: the steps, their sources, and never "no past (salat|prayers) to make up" (B6)', async () => {
  await render(<GhuslSheet visible onClose={jest.fn()} />);
  await press('ghusl-s0');
  expect(screen.getByTestId('ghusl-s0').props.accessibilityState.checked).toBe(true);
  expect(screen.getByText(/Muslim 332c/)).toBeTruthy();
  expect(screen.queryByText(/no past (salat|prayers)/)).toBeNull();
});

it('ghusl in discreet mode: the sources are named but open no browser, which keeps a history', async () => {
  mockDiscreet = true;
  await render(<GhuslSheet visible onClose={jest.fn()} />);
  mockDiscreet = false;
  expect(screen.getByText(/Muslim 332c/)).toBeTruthy();
  expect(screen.queryAllByRole('link')).toHaveLength(0);
});

describe('settings', () => {
  const open = async (r: CycleRecord, over: { discreet?: boolean; offline?: boolean } = {}) => {
    const on = {
      onBack: jest.fn(),
      onSchool: jest.fn(),
      onDiscreet: jest.fn(),
      onFlowers: jest.fn(),
      onPregnancy: jest.fn(),
    };
    await render(
      <RayhanahSettings
        record={r}
        today={today}
        discreet={!!over.discreet}
        flowers={false}
        offline={!!over.offline}
        busy={false}
        {...on}
      />
    );
    return on;
  };

  it('shows the majority position when she never chose a school, and can be changed', async () => {
    const on = await open(STATES['settings-new'].record);
    await press('setting-school');
    const checked = (s: string) =>
      screen.getByTestId(`school-${s}`).props.accessibilityState.checked as boolean;
    expect([checked('hanafi'), checked('majority')]).toEqual([false, true]);
    await press('school-hanafi');
    expect(on.onSchool).toHaveBeenCalledWith('hanafi');
  });

  it('expecting: only with a date, and off at once', async () => {
    const on = await open(record);
    await press('setting-pregnant');
    await press('due-save');
    expect(on.onPregnancy).not.toHaveBeenCalled();
    await press('due-date');
    await press('due-date-2027-02-20');
    await press('due-save');
    expect(on.onPregnancy).toHaveBeenCalledWith('2027-02-20');
    const off = await open(STATES.expecting.record);
    await press('setting-pregnant');
    expect(off.onPregnancy).toHaveBeenCalledWith(null);
  });
});
