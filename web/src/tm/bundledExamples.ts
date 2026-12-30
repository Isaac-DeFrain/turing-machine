import type { InitFormat } from "./types";

import binaryAddInit from "../../../examples/binary_add/init.yaml?raw";
import binaryAddRules from "../../../examples/binary_add/rules.csv?raw";
import bitFlipInit from "../../../examples/bit_flip/init.yaml?raw";
import bitFlipRules from "../../../examples/bit_flip/rules.csv?raw";
import busyBeaver2Init from "../../../examples/busy_beaver_2/init.yaml?raw";
import busyBeaver2Rules from "../../../examples/busy_beaver_2/rules.csv?raw";
import busyBeaver3Init from "../../../examples/busy_beaver_3/init.yaml?raw";
import busyBeaver3Rules from "../../../examples/busy_beaver_3/rules.csv?raw";
import eraseOnesInit from "../../../examples/erase_ones/init.yaml?raw";
import eraseOnesRules from "../../../examples/erase_ones/rules.csv?raw";
import findDoubleOneInit from "../../../examples/find_double_one/init.yaml?raw";
import findDoubleOneRules from "../../../examples/find_double_one/rules.csv?raw";
import mod3CounterInit from "../../../examples/mod3_counter/init.yaml?raw";
import mod3CounterRules from "../../../examples/mod3_counter/rules.csv?raw";
import parityInit from "../../../examples/parity/init.yaml?raw";
import parityRules from "../../../examples/parity/rules.csv?raw";
import rule110Init from "../../../examples/rule_110/init.yaml?raw";
import rule110Rules from "../../../examples/rule_110/rules.csv?raw";
import unaryIncrementInit from "../../../examples/unary_increment/init.yaml?raw";
import unaryIncrementRules from "../../../examples/unary_increment/rules.csv?raw";

export interface BundledExample {
  id: string;
  label: string;
  rules: string;
  init: string;
  initFormat: InitFormat;
}

export const BUNDLED_EXAMPLES: BundledExample[] = [
  {
    id: "binary_add",
    label: "Binary add",
    rules: binaryAddRules,
    init: binaryAddInit,
    initFormat: "yaml",
  },
  {
    id: "bit_flip",
    label: "Bit flip",
    rules: bitFlipRules,
    init: bitFlipInit,
    initFormat: "yaml",
  },
  {
    id: "busy_beaver_2",
    label: "Busy beaver (2-state)",
    rules: busyBeaver2Rules,
    init: busyBeaver2Init,
    initFormat: "yaml",
  },
  {
    id: "busy_beaver_3",
    label: "Busy beaver (3-state)",
    rules: busyBeaver3Rules,
    init: busyBeaver3Init,
    initFormat: "yaml",
  },
  {
    id: "erase_ones",
    label: "Erase ones",
    rules: eraseOnesRules,
    init: eraseOnesInit,
    initFormat: "yaml",
  },
  {
    id: "find_double_one",
    label: "Find double one",
    rules: findDoubleOneRules,
    init: findDoubleOneInit,
    initFormat: "yaml",
  },
  {
    id: "mod3_counter",
    label: "Mod 3 counter",
    rules: mod3CounterRules,
    init: mod3CounterInit,
    initFormat: "yaml",
  },
  {
    id: "parity",
    label: "Parity",
    rules: parityRules,
    init: parityInit,
    initFormat: "yaml",
  },
  {
    id: "rule_110",
    label: "Rule 110",
    rules: rule110Rules,
    init: rule110Init,
    initFormat: "yaml",
  },
  {
    id: "unary_increment",
    label: "Unary increment",
    rules: unaryIncrementRules,
    init: unaryIncrementInit,
    initFormat: "yaml",
  },
];

export const DEFAULT_BUNDLED_EXAMPLE_ID = "binary_add";

export function bundledExampleById(id: string): BundledExample | undefined {
  return BUNDLED_EXAMPLES.find((example) => example.id === id);
}
