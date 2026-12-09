// Replace member names in presentation text while leaving source records intact.
const ownerName = /[樊梵][高皋髙]一格|(?<![a-z0-9])(?:caesar[ ._-]+fan|fan[ ._-]+caesar|caesar)(?![a-z0-9])/gi;
const familyMemberName = /黄宇辰/g;

export function publicText(value) {
  return String(value ?? '').replace(ownerName, '本人').replace(familyMemberName, '家庭成员');
}
