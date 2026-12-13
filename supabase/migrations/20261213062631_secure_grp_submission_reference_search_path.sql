-- Prevent objects outside the intended schema from shadowing names in this trigger.
alter function public.assign_grp_submission_reference() set search_path = '';
