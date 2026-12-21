// Small facility coefficients must stay editable even after JSON serialization.
export function decimalText(value) {
  if (value==null) return '';
  return typeof value==='number' && String(value).includes('e-')
    ? value.toFixed(8).replace(/0+$/,'').replace(/[.]$/,'') : String(value);
}

// Android can override lang=en. Keep native step and range validation off-screen.
export function numericValidity(input) {
  if (input.type !== 'text') return input.validity;
  const probe = input.cloneNode(false);
  probe.type = 'number';
  probe.value = input.value;
  if (input.value && !probe.value) return {valid:false, valueMissing:true};
  return probe.validity;
}
if (typeof document !== 'undefined') document.addEventListener('input', ({target}) => {
  if (!target.matches('input[type=text][inputmode=decimal]') || !target.value.includes(',')) return;
  const {selectionStart,selectionEnd} = target;
  target.value = target.value.replaceAll(',', '.');
  target.setSelectionRange(selectionStart,selectionEnd);
}, true);
