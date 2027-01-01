// Whether an item is disabled.
const isDisabled = (item, now = Date.now()) => !!item?.disabledAt && Date.parse(item.disabledAt) <= now;
export {
  isDisabled
};
