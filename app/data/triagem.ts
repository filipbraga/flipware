import { DIAGNOSTIC_TESTS } from "./tests";

export const steps = DIAGNOSTIC_TESTS.filter(test => test.id !== "laudo")
  .sort((a, b) => a.code.localeCompare(b.code));

export type Verdict = "pending" | "ok" | "fail" | "na";
export interface Result {
  id: string;
  label: string;
  category: string;
  status: Verdict;
  notes: string;
  evidence: string;
}

export const progressKey = "flipware_triagem_progress_v1";
export const reportKey = "flipware_triagem_laudo_v1";
