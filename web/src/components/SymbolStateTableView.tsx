import { DOT_BLANK_SYMBOL } from "../constants";
import type { SymbolStateTable } from "../tm/types";
import { transitionCellNextState } from "../tm/format";
import { formatTapeSymbol, tapeSymbolsEqual } from "../tm/symbolDisplay";

interface SymbolStateTableViewProps {
  table: SymbolStateTable;
  state: string;
  headSymbol: string;
  halted: boolean;
}

const headerCellClass =
  "border border-line bg-surface px-2 py-1.5 text-center text-xs font-semibold";
const rowHeaderClass = `${headerCellClass} font-mono`;
const bodyCellClass =
  "border border-line px-2 py-1.5 text-center font-mono text-xs";

export function SymbolStateTableView({
  table,
  state,
  headSymbol,
  halted,
}: SymbolStateTableViewProps) {
  const stateCol = table.states.indexOf(state);

  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-sm">
        <thead>
          <tr>
            <th scope="col" className={`${headerCellClass} w-16 text-muted`}>
              head
            </th>
            {table.states.map((colState) => (
              <th key={colState} scope="col" className={headerCellClass}>
                {colState}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.read}>
              <th scope="row" className={rowHeaderClass}>
                {formatTapeSymbol(row.read) || DOT_BLANK_SYMBOL}
              </th>
              {row.cells.map((cell, colIdx) => {
                const isActive =
                  stateCol === colIdx && tapeSymbolsEqual(row.read, headSymbol);
                const isEmptyHalt = halted && isActive && cell === null;

                let cellClass = bodyCellClass;
                if (isEmptyHalt) {
                  cellClass +=
                    " bg-halted/18 font-semibold text-halted ring-1 ring-halted/40";
                } else if (isActive) {
                  cellClass += " bg-head font-bold text-ink";
                }

                return (
                  <td key={colIdx} className={cellClass}>
                    {cell === null
                      ? DOT_BLANK_SYMBOL
                      : transitionCellNextState(cell)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
