interface TapeProps {
  left: number;
  head: number;
  symbols: string;
}

export function Tape({ left, head, symbols }: TapeProps) {
  return (
    <div className="tape-wrap">
      <p className="tape-label">Tape</p>
      <div className="tape" aria-label="Tape cells around head">
        {symbols.split("").map((symbol, i) => {
          const index = left + i;
          const isHead = index === head;
          return (
            <span
              key={index}
              className={isHead ? "tape-cell head" : "tape-cell"}
              title={`index ${index}`}
              aria-current={isHead ? "true" : undefined}
            >
              {symbol || "_"}
            </span>
          );
        })}
      </div>
    </div>
  );
}
