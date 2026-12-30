import { InfoOutlined } from '@mui/icons-material';
import { Tooltip } from '@mui/material';
import type { MouseEvent } from 'react';

/**
 * The info icon with a tooltip used across the app. Inside a button, pass focusable={false}:
 * a focusable element can't sit in a button, and the click doesn't reach the button.
 */
export default function InfoTooltip({
  title,
  focusable = true,
}: {
  title: string;
  focusable?: boolean;
}) {
  return (
    <Tooltip title={title} enterTouchDelay={0} leaveTouchDelay={5000}>
      <InfoOutlined
        tabIndex={focusable ? 0 : undefined}
        aria-label={title}
        onClick={(event: MouseEvent) => event.stopPropagation()}
        onMouseDown={(event: MouseEvent) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        sx={{
          fontSize: 16,
          ml: 0.5,
          verticalAlign: 'middle',
          color: 'text.disabled',
        }}
      />
    </Tooltip>
  );
}
