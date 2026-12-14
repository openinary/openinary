// For tests: a D1 binding whose every statement is answered by `answer`,
// with rows as arrays of values in the query's column order (what drizzle
// reads through .raw()). Pass it to bindDb.

export function fakeD1(answer: (query: string, params: unknown[]) => unknown[][]) {
  return {
    prepare(query: string) {
      let params: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          params = values;
          return statement;
        },
        raw: async () => answer(query, params),
        run: async () => {
          answer(query, params);
          return { success: true, results: [], meta: { changes: 0 } };
        },
        all: async () => ({ success: true, results: answer(query, params), meta: {} }),
      };
      return statement;
    },
    batch: async () => {
      throw new Error("fakeD1: batch not supported");
    },
  } as unknown as Parameters<typeof import("./index.js").bindDb>[0];
}
