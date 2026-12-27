// Assign by content. A move clears the previous slot and can be undone in one step.
export function review(keys) {
  const allowed = new Set(keys);
  if (!allowed.size || allowed.size !== keys.length) throw Error('Each picture must be distinct.');
  let choices = keys.map(()=>null), cursor = 0;
  const history = [];
  const visit = index => {
    if (!Number.isInteger(index) || index < 0 || index >= keys.length) throw Error('Choose an existing caption.');
    cursor = index;
  };
  function remember() {
    if (history.length === 100) history.shift();
    history.push({choices:choices.slice(),cursor});
  }
  function clear() {
    if (!choices[cursor]) return;
    remember();
    choices[cursor] = null;
  }
  function set(key) {
    if (!allowed.has(key)) throw Error('Choose a picture in this draft.');
    if (choices[cursor] === key) return;
    remember();
    const old = choices.indexOf(key);
    if (old !== -1) choices[old] = null;
    choices[cursor] = key;
    if (old !== -1) { cursor = old; return; }
    const next = choices.findIndex((v,i)=>!v && i>cursor);
    if (next !== -1) cursor = next;
    else if (choices.includes(null)) cursor = choices.indexOf(null);
  }
  function undo() {
    if (history.length) ({choices, cursor} = history.pop());
  }
  return { visit, set, clear, undo, get cursor() {return cursor;}, get choices() {return choices.slice();},
    get count() {return choices.filter(Boolean).length;}, get canUndo() {return !!history.length;} };
}
