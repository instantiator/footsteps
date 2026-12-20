import { readFile } from "node:fs/promises";
import { Ajv, type AnySchema } from "ajv";
import { renamedKeyProblems } from "../src/components/core/logic/RenamedKeys.ts";

/**
 * Validates a JSON file against a JSON schema, listing every error.
 *
 * Replaces the unmaintained ajv-cli with the ajv library it wrapped, so the version is pinned in the
 * lockfile and covered by `npm audit`.
 */
const USAGE = "Usage: node scripts/validate-schema.ts <schema.json> <data.json>";

const readJson = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, "utf8"));

/** Whether a parsed value can be a JSON schema: an object, or `true`/`false`. */
const isSchema = (value: unknown): value is AnySchema =>
  typeof value === "boolean" || (typeof value === "object" && value !== null && !Array.isArray(value));

/**
 * Checks parsed data against a schema file.
 * @returns what is wrong with the data (old key names, or the schema's errors), or undefined when it is valid
 * @throws when the schema file can't be read or isn't a schema
 */
export async function schemaProblems(schemaFile: string, data: unknown): Promise<string | undefined> {
  const schema = await readJson(schemaFile);
  if (!isSchema(schema)) throw new Error(`${schemaFile} is not a JSON schema`);

  const renamed = renamedKeyProblems(data);
  if (renamed.length > 0) return `uses old names:\n${renamed.join("\n")}`;

  // The schema is generated from our types, whose unions (eg. a number or a named position) become union types
  const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
  const validate = ajv.compile(schema);
  return validate(data) ? undefined : `invalid:\n${ajv.errorsText(validate.errors, { separator: "\n" })}`;
}

async function main(): Promise<number> {
  const [schemaFile, dataFile] = process.argv.slice(2);
  if (!schemaFile || !dataFile) throw new Error("a schema and a data file are both needed");

  const problems = await schemaProblems(schemaFile, await readJson(dataFile));
  if (problems !== undefined) {
    console.error(`${dataFile} ${problems}`);
    return 1;
  }
  console.log(`${dataFile} valid`);
  return 0;
}

// Imported by the resource checks for its schema check, so it only runs as a command when run as one
if (import.meta.main)
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
      console.error(USAGE);
      process.exitCode = 2;
    });
