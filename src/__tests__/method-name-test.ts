import { ASR_MADHABS, CALC_METHODS } from '@bustandeen/core';

import { asrSchoolName, methodName } from '@/features/prayer-times/logic/methodName';
import { i18n } from '@/lib/i18n';

const en = i18n.getFixedT('en');
const bn = i18n.getFixedT('bn');

describe('the names of the calculation methods and ʿAṣr schools', () => {
  it.each(CALC_METHODS.map((m) => [m.id, m.label] as const))(
    '%s: core’s name in English, and one in Bangla script',
    (id, label) => {
      expect(methodName(en, id)).toBe(label);
      expect(methodName(bn, id)).toMatch(/^[\u0980-\u09FF(]/);
    }
  );

  it.each(ASR_MADHABS.map((m) => [m.id, m.label] as const))('ʿAṣr: %s', (id, label) => {
    expect(asrSchoolName(en, id)).toBe(label);
    expect(asrSchoolName(bn, id)).toMatch(/^[\u0980-\u09FF]/);
  });
});
