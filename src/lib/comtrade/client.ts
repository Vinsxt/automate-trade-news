export interface ComtradeQuery {
  reporterCode: number;
  period: string;
  cmdCode: string;
  flowCode: string;
}

export class ComtradeRequestError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "ComtradeRequestError";
  }
}
