import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    Box,
    Card,
    CardContent,
    Typography,
    Button,
    CircularProgress,
    Alert,
    Divider,
    Chip,
    Stack
} from '@mui/material';
import Grid from '@mui/material/Grid'; // תוקן ל-Grid2!
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import SearchIcon from '@mui/icons-material/Search';

// ייבוא פונקציית העדכון ושילוב קומפוננטת התמונות
import type { Case } from '../services/supabaseClient';
import { fetchCaseById, updateCaseStatus } from '../services/supabaseClient';
import { ImageAnalysisViewer } from './ImageAnalysisViewer'; 

export const CaseDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [caseData, setCaseData] = useState<Case | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [isUpdating, setIsUpdating] = useState<boolean>(false); // סטטוס עדכון

    useEffect(() => {
        const loadCase = async () => {
            if (!id) return;
            try {
                setLoading(true);
                const data = await fetchCaseById(id);
                setCaseData(data);
            } catch (err) {
                setError('שגיאה בטעינת פרטי התיק.');
            } finally {
                setLoading(false);
            }
        };
        loadCase();
    }, [id]);

    // הפונקציה שמופעלת בלחיצה על כפתורי ההחלטה
    const handleDecision = async (decision: 'approved' | 'rejected' | 'investigation_needed') => {
        if (!id) return;
        try {
            setIsUpdating(true);
            await updateCaseStatus(id, decision);
            navigate('/'); // חזרה לרשימה לאחר עדכון מוצלח
        } catch (err) {
            alert('אירעה שגיאה בעדכון התיק. נסה שוב.');
            setIsUpdating(false);
        }
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
                <CircularProgress color="primary" />
            </Box>
        );
    }

    if (error || !caseData) {
        return <Alert severity="error">{error || 'התיק לא נמצא'}</Alert>;
    }

    const { customer_payload, final_risk_level, has_coverage_gap, underwriter_summary } = caseData;
    const isHighRisk = final_risk_level === 'red';

    return (
        <Box>
            {/* כפתור חזרה וכותרת ראשית */}
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                <Button
                    startIcon={<ArrowForwardIcon />}
                    onClick={() => navigate('/')}
                    color="secondary"
                    sx={{ mr: 2 }}
                >
                    חזור לרשימה
                </Button>
                <Typography variant="h2" component="h1">
                    תיק חיתום: {customer_payload.personal_details?.first_name || ''} {customer_payload.personal_details?.last_name || ''}
                </Typography>
                <Box sx={{ flexGrow: 1 }} />
                <Chip
                    label={isHighRisk ? 'סיכון גבוה' : 'בדיקה נדרשת'}
                    color={isHighRisk ? 'error' : 'warning'}
                    sx={{ fontWeight: 'bold', fontSize: '1rem', py: 2.5 }}
                />
            </Box>

            <Grid container spacing={3}>
                {/* צד ימין: הצהרת הלקוח */}
                <Grid size={{ xs: 12, md: 6 }}>
                    <Card sx={{ height: '100%' }}>
                        <CardContent>
                            <Typography variant="h6" color="secondary" gutterBottom sx={{ fontWeight: 'bold' }}>
                                📋 הצהרת הלקוח
                            </Typography>
                            <Divider sx={{ mb: 2 }} />

                            <Stack spacing={2}>
                                <Box>
                                    <Typography variant="subtitle2" color="text.secondary">סוג נכס:</Typography>
                                    <Typography variant="body1">{customer_payload.property_description?.property_type || '---'}</Typography>
                                </Box>
                                <Box>
                                    <Typography variant="subtitle2" color="text.secondary">מפרט הנכס:</Typography>
                                    <Typography variant="body1">
                                        {customer_payload.property_description?.property_specs?.number_of_rooms || 0} חדרים, {customer_payload.property_description?.property_specs?.square_meters || 0} מ"ר
                                    </Typography>
                                </Box>
                                <Box>
                                    <Typography variant="subtitle2" color="text.secondary">תוספות שהוצהרו:</Typography>
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
                                        {customer_payload.property_description?.property_additions?.length > 0 ? (
                                            customer_payload.property_description.property_additions.map((addition, index) => (
                                                <Chip key={index} label={addition} size="small" variant="outlined" />
                                            ))
                                        ) : (
                                            <Typography variant="body2">לא דווחו תוספות</Typography>
                                        )}
                                    </Box>
                                </Box>
                                <Box>
                                    <Typography variant="subtitle2" color="text.secondary">היסטוריית תביעות (3 שנים):</Typography>
                                    <Typography variant="body1">{customer_payload.claims_and_refusals?.claims_last_3_years?.had_damages || '---'}</Typography>
                                </Box>
                            </Stack>
                        </CardContent>
                    </Card>
                </Grid>

                {/* צד שמאל: סיכום AI */}
                <Grid size={{ xs: 12, md: 6 }}>
                    <Card sx={{ height: '100%', border: isHighRisk ? '2px solid #e52054' : 'none' }}>
                        <CardContent>
                            <Typography variant="h6" color="primary" gutterBottom sx={{ fontWeight: 'bold' }}>
                                🤖 סיכום חיתום AI
                            </Typography>
                            <Divider sx={{ mb: 2 }} />

                            <Stack spacing={2}>
                                <Box>
                                    <Typography variant="subtitle2" color="text.secondary">מסקנת מערכת:</Typography>
                                    <Typography variant="body1" sx={{ fontWeight: 500 }}>
                                        {underwriter_summary || 'טרם התקבל סיכום AI'}
                                    </Typography>
                                </Box>
                                {has_coverage_gap && (
                                    <Alert severity="warning" sx={{ mt: 2 }}>
                                        זוהה פער פוטנציאלי בין ההצהרה לממצאים הוויזואליים!
                                    </Alert>
                                )}
                            </Stack>
                        </CardContent>
                    </Card>
                </Grid>

                {/* אזור גלריית התמונות */}
                <Grid size={{ xs: 12 }}>
                    <ImageAnalysisViewer caseId={id} />
                </Grid>

                {/* פאנל פעולות (Action Bar) */}
                <Grid size={{ xs: 12 }}>
                    <Card elevation={3}>
                        <CardContent sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
                                החלטת חתם סופית:
                            </Typography>
                            <Stack direction="row" spacing={2}>
                                <Button
                                    variant="outlined"
                                    color="warning"
                                    startIcon={<SearchIcon />}
                                    onClick={() => handleDecision('investigation_needed')}
                                    disabled={isUpdating}
                                >
                                    שלח לבדיקת חוקר
                                </Button>
                                <Button
                                    variant="contained"
                                    color="error"
                                    startIcon={<CancelIcon />}
                                    onClick={() => handleDecision('rejected')}
                                    disabled={isUpdating}
                                >
                                    דחה פוליסה
                                </Button>
                                <Button
                                    variant="contained"
                                    color="success"
                                    startIcon={isUpdating ? <CircularProgress size={20} color="inherit" /> : <CheckCircleIcon />}
                                    onClick={() => handleDecision('approved')}
                                    disabled={isUpdating}
                                    sx={{ bgcolor: '#4caf50', '&:hover': { bgcolor: '#388e3c' } }}
                                >
                                    אשר פוליסה
                                </Button>
                            </Stack>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>
        </Box>
    );
};