/** Tiene solo le cifre esadecimali e inserisce i due punti: "001a79ab" → "00:1A:79:AB". */
export const formatMac = (v: string) => v.replace(/[^0-9a-f]/gi, '').slice(0, 12).toUpperCase().match(/.{1,2}/g)?.join(':') ?? ''

export const isMac = (v: string) => /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(v)
