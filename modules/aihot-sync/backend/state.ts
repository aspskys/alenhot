import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { entrySchema, ENTRY_LIMIT } from "./feed.ts";

const stateSchema = z.object({
  items: z.array(entrySchema).max(ENTRY_LIMIT),
  validatedAt: z.number().nullable(),
  nextCheck: z.number(),
  etag: z.string().nullable(),
});
type State = z.infer<typeof stateSchema>;

export async function readState(file: string): Promise<State> {
  try {
    return stateSchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { items: [], validatedAt: null, nextCheck: 0, etag: null };
  }
}

export async function writeState(file: string, state: State): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, JSON.stringify(state), { mode: 0o600, flag: "wx" });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}
