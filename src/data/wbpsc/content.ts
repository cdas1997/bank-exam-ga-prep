import { defineExam } from '@/data/define';
import { loadBank } from '@/lib/bank';
import { loadNotes } from '@/lib/notes';
import { loadPlan } from '@/lib/plan';
import type { Exam } from '@/lib/types';
import bankText from './bank.json?raw';
import notesText from './notes.json?raw';
import planText from './plan.json?raw';
import { WBPSC_CONFIG } from './config';

/** Downloaded only when the course is opened: the bank, notes and routine are several megabytes of Bengali text. */
export const wbpscClerk: Exam = defineExam(WBPSC_CONFIG, loadBank(JSON.parse(bankText)), {
  notes: loadNotes(JSON.parse(notesText)),
  plan: loadPlan(JSON.parse(planText)),
});
