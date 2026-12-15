import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
} from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AssetValuationIssue,
  RecalculateHoldingsResponse,
} from '../../services/invest/investServices.ts';
import AssetValueHistoryDrawer from '../invest/assets/AssetValueHistoryDrawer.tsx';

type Props = {
  result: RecalculateHoldingsResponse;
  onClose: () => void;
};

const formatMonths = (issue: AssetValuationIssue) => {
  const from = `${issue.month}/${issue.year}`;
  const to = `${issue.to_month}/${issue.year === issue.to_year ? issue.year : issue.to_year}`;
  return from === to ? from : `${from} - ${to}`;
};

const RecalculateHoldingsResultDialog = ({ result, onClose }: Props) => {
  const { t } = useTranslation();
  // The value history drawer replaces the dialog while it is open, and the dialog comes back when it closes.
  const [reviewedIssue, setReviewedIssue] =
    useState<AssetValuationIssue | null>(null);

  const getIssueText = (issue: AssetValuationIssue) =>
    issue.month === undefined
      ? t(`investments.holdings.${issue.code}`)
      : t(`investments.snapshotIssues.${issue.code}`, {
          asset: issue.asset_name,
          date: formatMonths(issue),
        });

  return (
    <>
      <Dialog
        fullWidth
        maxWidth="sm"
        open={reviewedIssue === null}
        onClose={onClose}
      >
        <DialogTitle>
          {t('profile.recalculateInvestHoldingsResultTitle')}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {t('profile.recalculateInvestHoldingsResult', {
              months: result.snapshots_updated,
              assets: result.assets_recalculated,
            })}
          </DialogContentText>
          <DialogContentText sx={{ mt: 2 }}>
            {result.issues.length > 0
              ? t('profile.recalculateInvestHoldingsIssues')
              : t('profile.recalculateInvestHoldingsNoIssues')}
          </DialogContentText>
          <List>
            {result.issues.map((issue) => (
              <ListItem
                key={`${issue.asset_id}-${issue.code}-${issue.year}-${issue.month}`}
                disableGutters
                secondaryAction={
                  <Button onClick={() => setReviewedIssue(issue)}>
                    {t('profile.reviewValues')}
                  </Button>
                }
              >
                <ListItemText
                  sx={{ pr: 10 }}
                  primary={issue.asset_name}
                  secondary={getIssueText(issue)}
                />
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>{t('common.close')}</Button>
        </DialogActions>
      </Dialog>
      {reviewedIssue && (
        <AssetValueHistoryDrawer
          isOpen
          onClose={() => setReviewedIssue(null)}
          assetId={reviewedIssue.asset_id}
          assetName={reviewedIssue.asset_name}
          highlightMonth={reviewedIssue.month}
          highlightYear={reviewedIssue.year}
        />
      )}
    </>
  );
};

export default RecalculateHoldingsResultDialog;
