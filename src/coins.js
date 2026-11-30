// Each charged job holds one coin. Older jobs have a zero charge.
export const balanceSql = `u.coinGrant - (
  SELECT count(*) FROM jobs charged WHERE charged.userId=u.id AND charged.coinCharge=1
)`;

export const insufficientCoins = 'You need 1 Boob Coin to generate.';

export async function balanceFor(env,userId) {
  return env.DB.prepare(`SELECT ${balanceSql} AS coins FROM users u WHERE u.id=?`).bind(userId).first('coins');
}
