import type { AsrMadhab, CalculationMethodId } from '@bustandeen/core';
import type { TFunction } from 'i18next';

/** A calculation method's name in the app's language: core has it in English only. The Bangla is the website's. */
export const methodName = (t: TFunction, id: CalculationMethodId): string =>
  t(`app.calcMethods.${id}`);

/** The ʿAṣr school's name in the app's language. */
export const asrSchoolName = (t: TFunction, id: AsrMadhab): string => t(`app.asrSchools.${id}`);
