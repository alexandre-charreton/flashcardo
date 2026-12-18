/** The UI's contract for the update banner (ADR-005). `src/app` implements it; `src/ui` never imports from `src/app`. */
export interface UpdatePrompt {
  readonly visible: boolean; // a new version is waiting and the banner was not dismissed
  readonly updating: boolean; // "Update" was tapped
  readonly update: () => void; // function properties, not methods: no unbound-method lint when passed as callbacks
  readonly later: () => void;
}

/** No update flow: dev server and tests. */
export const NO_UPDATE: UpdatePrompt = {
  visible: false,
  updating: false,
  update: () => undefined,
  later: () => undefined,
};
