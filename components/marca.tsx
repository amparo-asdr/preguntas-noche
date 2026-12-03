// Firma de la noche: BEERS & CODE con CODE sobre ámbar. Sirve en celular y en la tele.
export function Marca({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-baseline font-black uppercase tracking-tight leading-none ${className}`}>
      BEERS&nbsp;&amp;&nbsp;<span className="bg-[var(--ambar)] px-[0.18em]">CODE</span>
    </span>
  );
}
