import type { SymbolStateTable } from "../tm/types";
import { transitionCellNextState } from "../tm/format";

interface SymbolStateTableViewProps {
  table: SymbolStateTable;
  state: string;
  headSymbol: string;
  halted: boolean;
}

export function SymbolStateTableView({
  table,
  state,
  headSymbol,
  halted,
}: SymbolStateTableViewProps) {
  const stateCol = table.states.indexOf(state);

  return (
    <div className="mt-5">
      <p className="mb-2 text-sm text-muted">Symbol state table</p>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="w-16 border border-line bg-surface px-2 py-1 text-center text-xs text-muted"
              >
                head
              </th>
              {table.states.map((colState) => (
                <th
                  key={colState}
                  scope="col"
                  className="border border-line bg-surface px-2 py-1 font-mono text-xs"
                >
                  {colState}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.read}>
                <th
                  scope="row"
                  className="border border-line bg-surface px-2 py-1 font-mono text-xs"
                >
                  {row.read}
                </th>
                {row.cells.map((cell, colIdx) => {
                  const isActive =
                    stateCol === colIdx && row.read === headSymbol;
                  const isEmptyHalt = halted && isActive && cell === null;

                  let cellClass =
                    "border border-line px-2 py-1 text-center font-mono text-xs transition-colors duration-200";
                  if (isEmptyHalt) {
                    cellClass +=
                      " bg-halted/18 font-semibold text-halted ring-1 ring-halted/40";
                  } else if (isActive) {
                    cellClass += " border-head-line bg-head font-bold";
                  }

                  return (
                    <td key={colIdx} className={cellClass}>
                      {cell === null ? "·" : transitionCellNextState(cell)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
