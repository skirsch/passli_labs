// Text from outside, as the demos keep it.
const fields={name:['fullName'],address:['street','city','region postalCode','country'],phone:['phoneNumber'],email:['email'],known_traveler:['knownTravelerNumber']};
export const plainText=(value,max=200)=>typeof value==='string'?value.trim().slice(0,max):'';
/** The parts of an item that are not empty. The state and the ZIP code belong together. */
export const partsOf=(name,value)=>fields[name].map(keys=>keys.split(' ').map(key=>plainText(value?.[key])).filter(Boolean).join(' ')).filter(Boolean);
