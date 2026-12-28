const names=['Level 1','Level 2','Level 3'];
export function approvalLabel(value){const number=typeof value==='string'&&/^[1-3]$/.test(value)?Number(value):value;return Number.isInteger(number)&&number>=1&&number<=3?names[number-1]:'Unsupported approval level';}
