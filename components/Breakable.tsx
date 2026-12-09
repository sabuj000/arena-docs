import { Fragment } from 'react'

// Lets a long path wrap after a slash rather than inside a word. Copied text is unchanged.
export function Breakable({ text }: { text: string }) {
  return text.split('/').map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? (
        <>
          /<wbr />
        </>
      ) : null}
      {part}
    </Fragment>
  ))
}
