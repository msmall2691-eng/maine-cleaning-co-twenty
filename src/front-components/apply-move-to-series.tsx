import { useEffect } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { enqueueSnackbar, unmountFrontComponent, useRecordId } from 'twenty-sdk/front-component';

import { FC_APPLY_MOVE_TO_SERIES_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/**
 * "Apply this date to all future visits", from anywhere in the CRM.
 *
 * The dispatch board can ask which kind of move someone means *before* it
 * happens, because it owns that form. Twenty's own calendar cannot: dragging a
 * card is a plain field edit with no room for a question, and by the time
 * anything can react the visit has already moved. So the same choice is
 * offered afterwards instead, as an action on the visit itself — drag it, then
 * say "actually, that's their new day".
 *
 * Headless on purpose. It has no interface of its own: it runs, reports what
 * happened, and unmounts. The confirmation the operator sees is Twenty's own
 * command-menu prompt, and the result is a snackbar.
 */
const ApplyMoveToSeries = () => {
  const recordId = useRecordId();

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!recordId) {
        await enqueueSnackbar({ message: 'No visit selected.', variant: 'error' });
        unmountFrontComponent();

        return;
      }

      try {
        // No date: the visit is already where it should be. `scope: future`
        // re-spaces the rest of the series onto the plan's cadence counting
        // from here, which is exactly what "this is the new day" means.
        const result = await new RestApiClient().post<{
          ok: boolean;
          warnings?: string[];
          error?: string;
        }>('/s/dispatch/reschedule', { jobId: recordId, scope: 'future' });

        if (cancelled) {
          return;
        }

        await enqueueSnackbar({
          message: result.ok
            ? (result.warnings?.join(' ') ?? 'Future visits lined up.')
            : (result.error ?? 'Could not update the series.'),
          variant: result.ok ? 'success' : 'error',
        });
      } catch (error) {
        if (!cancelled) {
          await enqueueSnackbar({
            message: error instanceof Error ? error.message : 'Could not update the series.',
            variant: 'error',
          });
        }
      } finally {
        unmountFrontComponent();
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [recordId]);

  return null;
};

export default defineFrontComponent({
  universalIdentifier: FC_APPLY_MOVE_TO_SERIES_UNIVERSAL_IDENTIFIER,
  name: 'apply-move-to-series',
  description:
    "Line up a recurring visit's later dates with this one, and make it the plan's standing day.",
  isHeadless: true,
  component: ApplyMoveToSeries,
});
