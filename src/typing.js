// typing a name or an email must not move the animal, or turn on the microphone
export const typing = e => !!e.target?.closest?.('input,textarea,select,[contenteditable]')
