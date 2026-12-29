// tells what was checked, and remembers it if it is wrong
export type Report = (isGood: boolean, what: string) => void;
