import React, { useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Divider,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import TuneIcon from '@mui/icons-material/Tune';

import { VectorStorePicker } from './VectorStorePicker';
import { SkillPicker } from './SkillPicker';
import type { Skill } from '../types';

export interface AdvancedOptionsProps {
  vectorStoreIds: string[];
  onVectorStoreIdsChange: (ids: string[]) => void;
  defaultVectorStoreIds: string[] | null;
  teamVectorStores?: string[] | null;
  skillId: string;
  skills: Skill[];
  onSkillChange: (skillId: string) => void;
  settingsCustomized: boolean;
  onOpenSettings: () => void;
}

/** Keeps grounding, skill and response tuning out of the primary toolbar. */
export function AdvancedOptions({
  vectorStoreIds,
  onVectorStoreIdsChange,
  defaultVectorStoreIds,
  teamVectorStores,
  skillId,
  skills,
  onSkillChange,
  settingsCustomized,
  onOpenSettings,
}: AdvancedOptionsProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const open = Boolean(anchorEl);
  const customized = settingsCustomized || vectorStoreIds.length > 0 || !!skillId;

  return (
    <>
      <Tooltip title="Knowledge, skill and response settings">
        <Badge variant="dot" color="primary" invisible={!customized}>
          <Button
            aria-label="Advanced options"
            aria-expanded={open}
            onClick={event => setAnchorEl(event.currentTarget)}
            size="small"
            variant="text"
            color="inherit"
            startIcon={<TuneIcon fontSize="small" />}
            sx={{
              minWidth: 0,
              flexShrink: 0,
              textTransform: 'none',
              px: 1,
              '& .MuiButton-startIcon': {
                m: 0,
                '@container (min-width: 600px)': { mr: 1 },
              },
            }}
          >
            <Box
              component="span"
              sx={{
                display: 'none',
                '@container (min-width: 600px)': { display: 'inline' },
              }}
            >
              Advanced
            </Box>
          </Button>
        </Badge>
      </Tooltip>
      <Popover
        // The pickers apply defaults and team scoping while the popover is closed.
        keepMounted
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Stack spacing={2} sx={{ p: 2, width: 340, maxWidth: 'calc(100vw - 32px)' }}>
          <Box>
            <Typography variant="subtitle2">Advanced options</Typography>
            <Typography variant="caption" color="text.secondary">
              Optional grounding and response controls
            </Typography>
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary">
              Knowledge
            </Typography>
            <VectorStorePicker
              value={vectorStoreIds}
              onChange={onVectorStoreIdsChange}
              defaultVectorStoreIds={defaultVectorStoreIds}
              extraStores={teamVectorStores}
            />
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary">
              Skill
            </Typography>
            <SkillPicker value={skillId} skills={skills} onChange={onSkillChange} />
          </Box>
          <Divider />
          <Box>
            <Button
              variant="outlined"
              fullWidth
              startIcon={<TuneIcon />}
              onClick={() => {
                setAnchorEl(null);
                onOpenSettings();
              }}
              sx={{ textTransform: 'none' }}
            >
              Response settings
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Tone, focus, verbosity, reasoning and web search
            </Typography>
          </Box>
        </Stack>
      </Popover>
    </>
  );
}
