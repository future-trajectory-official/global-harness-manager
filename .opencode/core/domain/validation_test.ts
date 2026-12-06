import { assertEquals, assertThrows } from "@std/assert";
import { assertNextVersion } from "./validation.ts";

/** AC4: 2以上の整数を受理することを確認する。 */
Deno.test("assertNextVersion - 2以上の整数を受理する", () => {
  for (const version of [2, 3, 12, 100]) {
    assertEquals(assertNextVersion(version, "ProductGoal nextVersion"), undefined);
  }
});

/** AC4: 1以下を拒否することを確認する。 */
Deno.test("assertNextVersion - 1以下はエラー（初版1をpivotで再利用させない）", () => {
  for (const version of [1, 0, -1]) {
    assertThrows(
      () => assertNextVersion(version, "ProductGoal nextVersion"),
      Error,
      "INVALID_INPUT: ProductGoal nextVersion must be an integer greater than or equal to 2",
    );
  }
});

/** AC4: 非整数を拒否することを確認する。 */
Deno.test("assertNextVersion - 非整数はエラー", () => {
  for (const version of [2.5, NaN, Infinity]) {
    assertThrows(
      () => assertNextVersion(version, "ProductGoal nextVersion"),
      Error,
      "INVALID_INPUT",
    );
  }
});
