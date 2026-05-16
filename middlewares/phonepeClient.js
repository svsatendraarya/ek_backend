// middlewares/phonepeClient.js

import { StandardCheckoutClient, Env } from 'pg-sdk-node';

const clientId = process.env.PHONEPE_MERCHANT_ID;
const clientSecret = process.env.PHONEPE_SALT_KEY;
const clientVersion = parseInt(process.env.PHONEPE_SALT_INDEX);
// const env = Env.SANDBOX;  // Change to Env.PRODUCTION on live
const env = Env.PRODUCTION;

export const phonepeClient = StandardCheckoutClient.getInstance(
    clientId,
    clientSecret,
    clientVersion,
    env
);

