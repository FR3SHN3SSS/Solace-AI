import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listMoodEntries from "./tools/list-mood-entries";
import logMoodEntry from "./tools/log-mood-entry";
import listJournalEntries from "./tools/list-journal-entries";
import createJournalEntry from "./tools/create-journal-entry";
import listThoughtRecords from "./tools/list-thought-records";
import listHabits from "./tools/list-habits";
import logHabit from "./tools/log-habit";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "solace-mcp",
  title: "Solace CBT Companion",
  version: "0.1.0",
  instructions:
    "Tools for the Solace CBT companion app. Read and record the signed-in user's mood check-ins, journal entries, thought records, and habit progress. All calls run as the authenticated user with row-level security enforced.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    listMoodEntries,
    logMoodEntry,
    listJournalEntries,
    createJournalEntry,
    listThoughtRecords,
    listHabits,
    logHabit,
  ],
});
