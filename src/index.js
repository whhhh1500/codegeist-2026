import Resolver from '@forge/resolver';
import {
  buildIssueBrief,
  listPendingForUser,
  approveRequest,
  declineRequest,
  delegateApprovals,
  askRequester,
  onStaleNudge as runNudge,
  issueKeyOf,
} from './service.js';

const resolver = new Resolver();

resolver.define('getBrief', async (req) => {
  const key = issueKeyOf(req, req.context?.extension?.issue?.key);
  return buildIssueBrief(key);
});

resolver.define('listPending', async () => listPendingForUser());

resolver.define('approve', async (req) => approveRequest({ ...req.payload, context: req.context, issueKey: issueKeyOf(req, req.context?.extension?.issue?.key) }));
resolver.define('decline', async (req) => declineRequest({ ...req.payload, context: req.context, issueKey: issueKeyOf(req, req.context?.extension?.issue?.key) }));
resolver.define('delegate', async (req) => delegateApprovals({ ...req.payload, context: req.context }));
resolver.define('askRequester', async (req) => askRequester({ ...req.payload, context: req.context, issueKey: issueKeyOf(req, req.context?.extension?.issue?.key) }));

export const handler = resolver.getDefinitions();

export const listPendingFn = async (payload) => listPendingForUser(payload);
export const getBriefFn = async (payload) => buildIssueBrief(issueKeyOf({ payload }));
export const approveFn = async (payload) => approveRequest(payload);
export const declineFn = async (payload) => declineRequest(payload);
export const delegateFn = async (payload) => delegateApprovals(payload);
export const askRequesterFn = async (payload) => askRequester(payload);
export const onStaleNudge = async () => runNudge();
