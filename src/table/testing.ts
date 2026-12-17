/** For tests: a loop that should end soon. If it never does, the test fails instead of running forever. */
export const soon = (most = 200_000) => {
  let turns = 0;
  return () => {
    if (++turns > most) throw new Error(`still going after ${most} turns`);
  };
};
