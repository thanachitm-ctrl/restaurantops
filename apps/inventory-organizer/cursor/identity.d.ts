export type Identity =
  | {
      verified: true;
      sub: string;
      email: string;
      name: string;
      simulated?: boolean;
      kind: "person" | "key";
    }
  | { verified: false; reason: string };

export function getIdentity(request: Request): Promise<Identity>;
export function requireIdentity(request: Request): Promise<Extract<Identity, { verified: true }> | Response>;
