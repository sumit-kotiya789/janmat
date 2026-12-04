// The part of mapshaper's API that scripts/fetch-geo.ts uses (the package ships no types).
declare module "mapshaper" {
  const mapshaper: {
    applyCommands(commands: string, input: Record<string, unknown>): Promise<Record<string, string | Uint8Array>>;
  };
  export default mapshaper;
}
