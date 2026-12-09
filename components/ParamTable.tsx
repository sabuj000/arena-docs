import { Breakable } from './Breakable'

type Row = { name: string; type: string; required?: boolean; desc: string }

// Short values stay on one line, so a phrase does not stack one word per line in a narrow column.
const fit = (text: string) => (text.length <= 22 ? 'short' : undefined)

export function ParamTable({ rows }: { rows: Row[] }) {
  return (
    <div className="params">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td data-label="Name">
                <code className={fit(r.name)}>
                  <Breakable text={r.name} />
                </code>
                {r.required ? <span className="req">required</span> : null}
              </td>
              <td data-label="Type">
                <code className={fit(r.type)}>
                  <Breakable text={r.type} />
                </code>
              </td>
              <td data-label="Description">{r.desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
