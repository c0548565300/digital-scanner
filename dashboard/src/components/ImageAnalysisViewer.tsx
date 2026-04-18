import React, { useEffect, useState } from 'react';
import {
    Box, Typography, CircularProgress, Alert, Card, CardMedia, CardContent,
    Chip, List, ListItem, ListItemIcon, ListItemText, Divider
} from '@mui/material';
import Grid from '@mui/material/Grid';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CenterFocusStrongIcon from '@mui/icons-material/CenterFocusStrong';
import type { ImageAnalysis } from '../services/supabaseClient';
import { fetchImageAnalyses } from '../services/supabaseClient';

interface Props {
    caseId: string;
}

export const ImageAnalysisViewer: React.FC<Props> = ({ caseId }) => {
    const [images, setImages] = useState<ImageAnalysis[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadImages = async () => {
            try {
                setLoading(true);
                const data = await fetchImageAnalyses(caseId);
                setImages(data);
            } catch (err) {
                setError('שגיאה בטעינת ניתוח התמונות.');
            } finally {
                setLoading(false);
            }
        };
        loadImages();
    }, [caseId]);

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                <CircularProgress />
            </Box>
        );
    }

    if (error) return <Alert severity="error">{error}</Alert>;

    if (images.length === 0) {
        return (
            <Card sx={{ bgcolor: 'background.default', borderStyle: 'dashed', borderWidth: 2, borderColor: 'divider' }}>
                <CardContent sx={{ textAlign: 'center', py: 5 }}>
                    <Typography variant="h6" color="text.secondary">
                        טרם נותחו תמונות עבור תיק זה.
                    </Typography>
                </CardContent>
            </Card>
        );
    }

    return (
        <Box sx={{ mt: 2 }}>
            <Typography variant="h5" color="secondary" gutterBottom sx={{ fontWeight: 'bold' }}>
                🖼️ גלריית תמונות וניתוח חדרים
            </Typography>

            <Grid container spacing={4}>
                {images.map((img) => {
                    const ai = img.ai_analysis_result;
                    const isRed = ai.traffic_light_status === 'red';

                    return (
                        <Grid size={{ xs: 12, lg: 6 }} key={img.id}>
                            <Card sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, border: isRed ? '2px solid #e52054' : 'none', height: '100%' }}>

                                {/* התמונה */}
                                <CardMedia
                                    component="img"
                                    sx={{ width: { xs: '100%', sm: 250 }, height: 250, objectFit: 'cover' }}
                                    image={img.image_url}
                                    alt={img.category}
                                />

                                {/* ניתוח ה-AI ליד התמונה */}
                                <CardContent sx={{ flex: 1 }}>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                        <Typography variant="h6" sx={{ fontWeight: 'bold' }}>{img.category}</Typography>
                                        <Chip
                                            label={ai.traffic_light_status === 'green' ? 'תקין' : isRed ? 'סיכון' : 'בדיקה'}
                                            color={ai.traffic_light_status === 'green' ? 'success' : isRed ? 'error' : 'warning'}
                                            size="small"
                                            sx={{ fontWeight: 'bold' }}
                                        />
                                    </Box>

                                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                        {ai.summary}
                                    </Typography>

                                    <Divider sx={{ my: 1 }} />

                                    {/* פערים שהתגלו */}
                                    <Typography variant="subtitle2" color="error" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <WarningAmberIcon fontSize="small" /> פערים שאותרו:
                                    </Typography>
                                    {ai.property_gaps && ai.property_gaps.length > 0 ? (
                                        <List dense sx={{ py: 0 }}>
                                            {ai.property_gaps.map((gap, i) => (
                                                <ListItem key={i} sx={{ px: 0 }}>
                                                    <ListItemIcon sx={{ minWidth: 28 }}><WarningAmberIcon color="error" fontSize="small" /></ListItemIcon>
                                                    <ListItemText primary={gap.gap_description} />
                                                </ListItem>
                                            ))}
                                        </List>
                                    ) : (
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>ללא פערים מיוחדים.</Typography>
                                    )}

                                    {/* עוגנים ויזואליים */}
                                    <Typography variant="subtitle2" color="primary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                                        <CenterFocusStrongIcon fontSize="small" /> עוגנים ויזואליים:
                                    </Typography>
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                                        {ai.visual_anchors && ai.visual_anchors.map((anchor, i) => (
                                            <Chip key={i} label={anchor.description} size="small" variant="outlined" />
                                        ))}
                                    </Box>

                                </CardContent>
                            </Card>
                        </Grid>
                    );
                })}
            </Grid>
        </Box>
    );
};