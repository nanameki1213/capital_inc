// ブランド型の ID をキーにした Record を扱う小さな道具。
// Object.keys などは string を返すので、キーの型を戻すためにここだけでアサーションを使う。
// GameState の Record は、domain の関数だけが作るので、キーは必ずその ID 型になっている。

export function keysOf<K extends string, V>(record: Readonly<Record<K, V>>): K[] {
  return Object.keys(record) as K[];
}

export function entriesOf<K extends string, V>(record: Readonly<Record<K, V>>): [K, V][] {
  return Object.entries<V>(record) as [K, V][];
}

export function valuesOf<K extends string, V>(record: Readonly<Record<K, V>>): V[] {
  return Object.values<V>(record);
}

export function recordFrom<K extends string, V>(
  entries: Iterable<readonly [K, V]>,
): Readonly<Record<K, V>> {
  return Object.fromEntries(entries) as Record<K, V>;
}

/** キーがあるときだけ値を返す（noUncheckedIndexedAccess に合わせて undefined を返しうる）。 */
export function lookup<K extends string, V>(record: Readonly<Record<K, V>>, key: K): V | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
