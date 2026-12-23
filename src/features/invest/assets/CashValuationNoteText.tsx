import { Typography } from '@mui/material';
import { Fragment } from 'react';

/** A month's note as a caption that only wraps between its parts. */
const CashValuationNoteText = ({ parts }: { parts: string[] }) => {
  if (parts.length === 0) return null;
  return (
    <Typography variant="caption" color="text.secondary" component="div">
      {parts.map((part, index) => (
        <Fragment key={part}>
          {index > 0 && ', '}
          <span style={{ whiteSpace: 'nowrap' }}>{part}</span>
        </Fragment>
      ))}
    </Typography>
  );
};

export default CashValuationNoteText;
