const varint = (n:number) => {
  const bytes:number[] = [];
  for (; n >= 128; n >>>= 7) bytes.push((n & 127) | 128);
  return Buffer.from([...bytes,n]);
};
const field = (id:number, data:Buffer|string) => {
  const bytes = Buffer.from(data as string);
  return Buffer.concat([varint(id * 8 + 2),varint(bytes.length),bytes]);
};
export const frame = (json:object) => Buffer.concat([
  Buffer.from([8,1,16,1,24,1,32,1]),
  ...Object.entries({type:'event',message_id:crypto.randomUUID(),sum:'1',seq:'0',trace_id:'mock'}).map(([k,v]) =>
    field(5,Buffer.concat([field(1,k),field(2,v)]))),
  field(8,JSON.stringify(json)),
]);
