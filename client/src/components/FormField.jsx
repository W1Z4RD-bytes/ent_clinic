export default function FormField({ label, name, type = 'text', required, as, children, ...rest }) {
  const id = `f-${name}`;
  const Tag = as || 'input';
  return (
    <label className="field" htmlFor={id}>
      <span>{label}{required && <em aria-hidden="true"> *</em>}</span>
      {Tag === 'select' ? (
        <select id={id} name={name} required={required} {...rest}>{children}</select>
      ) : (
        <Tag id={id} name={name} type={Tag === 'input' ? type : undefined} required={required} {...rest} />
      )}
    </label>
  );
}
