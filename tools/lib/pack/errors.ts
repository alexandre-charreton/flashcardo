/** Error raised by the content-pack build (docs/architecture.md §10.3). The CLI reports it and exits non-zero. */
export class PackBuildError extends Error {
  /** `ref` names the faulty source record, e.g. 'note 1700000000001' or 'kanji 山'. */
  constructor(
    message: string,
    readonly ref?: string,
  ) {
    super(message);
    this.name = 'PackBuildError';
  }
}
