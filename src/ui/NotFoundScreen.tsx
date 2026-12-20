import type * as React from 'react';
import { Link } from 'react-router';

export function NotFoundScreen(): React.JSX.Element {
  return (
    <>
      <h1>Page not found</h1>
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </>
  );
}
