import { Formik, Form } from 'formik';
import * as yup from 'yup';
import { alpha, useTheme } from '@mui/material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  useAuthStatus,
  useLogin,
  useRegister,
} from '../../services/auth/authHooks.ts';
import {
  ROUTE_DASHBOARD,
  ROUTE_RECOVER_PASSWORD,
  ROUTE_SETUP,
} from '../../providers/RoutesProvider.tsx';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertSeverity,
  useSnackbar,
} from '../../providers/SnackbarProvider.tsx';
import { useLoading } from '../../providers/LoadingProvider.tsx';
import { AxiosError } from 'axios';
import { consumePostLoginRedirect } from '../../utils/postLoginRedirect.ts';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const loader = useLoading();
  const authStatus = useAuthStatus(true);
  const loginRequest = useLogin();
  const registerRequest = useRegister();
  const { t } = useTranslation();
  const snackbar = useSnackbar();

  const [isLogin, setIsLogin] = useState(true);
  const [demoCredentials] = useState(() => {
    const hasDemoQueryParam = (search: string) => {
      return new URLSearchParams(search).get('isDemo') === 'true';
    };

    const shouldAutofillDemoCredentials =
      hasDemoQueryParam(location.search) || hasDemoQueryParam(window.location.search);

    return {
      username: shouldAutofillDemoCredentials ? 'demo' : '',
      password: shouldAutofillDemoCredentials ? 'demo' : '',
    };
  });
  const isDemoLoginShortcut = demoCredentials.username === 'demo';

  async function handleSubmit(
    username: string,
    password: string,
    email?: string,
  ) {
    if (isLogin) loginRequest.mutate({ username, password });
    else registerRequest.mutate({ username, password, email: email ?? '' });
  }

  const formValidationSchema = yup.object().shape({
    username: yup.string().min(3).required(t('login.fillAllFields')),
    password: yup.string().required(t('login.fillAllFields')),
    showEmail: yup.boolean(),
    email: yup
      .string()
      .email()
      .when('showEmail', (showEmail, schema) => {
        if (showEmail[0] == true)
          return schema.required(t('login.fillAllFields'));
        return schema;
      }),
  });

  useEffect(() => {
    if (loginRequest.isSuccess) {
      navigate(consumePostLoginRedirect() ?? ROUTE_DASHBOARD);
    } else if (loginRequest.isError) {
      snackbar.showSnackbar(
        t('login.wrongCredentialsError'),
        AlertSeverity.ERROR,
      );
    }
  }, [loginRequest.isSuccess, loginRequest.isError]);

  useEffect(() => {
    if (registerRequest.isSuccess) {
      snackbar.showSnackbar(
        t('login.userSuccessfullyAdded'),
        AlertSeverity.SUCCESS,
      );
      setIsLogin(true);
    } else if (registerRequest.isError) {
      const error = registerRequest.error as AxiosError;
      if (error?.response?.status === 401) {
        snackbar.showSnackbar(
          t('login.addUserDisabledError'), // Add this to your translations
          AlertSeverity.ERROR,
        );
      } else {
        snackbar.showSnackbar(
          t('common.somethingWentWrongTryAgain'),
          AlertSeverity.ERROR,
        );
      }
    }
  }, [registerRequest.isSuccess, registerRequest.isError]);

  useEffect(() => {
    if (authStatus.isAuthenticated) {
      navigate(consumePostLoginRedirect() ?? ROUTE_DASHBOARD);
    }
  }, [authStatus.isAuthenticated]);

  useEffect(() => {
    if (authStatus.needsSetup) {
      navigate(ROUTE_SETUP);
    }
  }, [authStatus.needsSetup]);

  useEffect(() => {
    // Show loading indicator when isLoading is true
    if (
      loginRequest.isPending ||
      registerRequest.isPending ||
      authStatus.isPending
    ) {
      loader.showLoading();
    } else {
      loader.hideLoading();
    }
  }, [loginRequest.isPending, registerRequest.isPending, authStatus.isPending]);

  return (
    <div>
      <Container maxWidth="xs">
        <Box
          p={3}
          height="100vh"
          display="flex"
          alignItems="center"
          justifyContent="center"
          flexDirection="column"
        >
          <img
            src={
              theme.palette.mode === 'dark'
                ? '/res/logo_light_plain_transparentbg.png'
                : '/res/logo_dark_transparentbg.png'
            }
            width="65%"
            style={{ marginBottom: 20 }}
          />
          {isDemoLoginShortcut && (
            <Paper
              elevation={0}
              sx={{
                width: '100%',
                mb: 2,
                p: 2,
                border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
                background: `linear-gradient(135deg, ${alpha(
                  theme.palette.primary.main,
                  theme.palette.mode === 'dark' ? 0.18 : 0.1,
                )}, ${alpha(theme.palette.background.paper, 0.96)})`,
              }}
            >
              <Box display="flex" justifyContent="space-between" gap={2}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700} gutterBottom>
                    {t('login.demoShortcutTitle')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t('login.demoShortcutDescription')}
                  </Typography>
                </Box>
              </Box>
              <Box
                mt={2}
                px={1.5}
                py={1.25}
                sx={{
                  borderRadius: 2,
                  backgroundColor: alpha(theme.palette.background.default, 0.7),
                  border: `1px solid ${alpha(theme.palette.primary.main, 0.14)}`,
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  {t('login.demoShortcutPrefillNotice')}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ mt: 0.75 }}
                >
                  {t('login.demoShortcutCredentials')}
                </Typography>
              </Box>
            </Paper>
          )}
          <Formik
            initialValues={{
              username: demoCredentials.username,
              password: demoCredentials.password,
              email: '',
              showEmail: !isLogin, // Dynamically set based on isLogin
            }}
            validationSchema={formValidationSchema}
            onSubmit={(values) =>
              handleSubmit(values.username, values.password, values.email)
            }
          >
            {(props) => {
              return (
                <Form>
                  {!isLogin && ( // Show email field only when not in login mode
                    (<TextField
                      id="email"
                      name="email"
                      label={t('login.email')}
                      margin="normal"
                      fullWidth
                      value={props.values.email}
                      onChange={props.handleChange}
                      onBlur={props.handleBlur}
                      error={props.touched.email && Boolean(props.errors.email)}
                      helperText={props.touched.email && props.errors.email}
                    />)
                  )}
                  <TextField
                    id="username"
                    name="username"
                    label={t('login.username')}
                    margin="normal"
                    fullWidth
                    value={props.values.username}
                    onChange={props.handleChange}
                    onBlur={props.handleBlur}
                    error={
                      props.touched.username && Boolean(props.errors.username)
                    }
                    helperText={props.touched.username && props.errors.username}
                  />
                  <TextField
                    id="password"
                    name="password"
                    label={t('login.password')}
                    type="password"
                    margin="normal"
                    fullWidth
                    value={props.values.password}
                    onChange={props.handleChange}
                    onBlur={props.handleBlur}
                    error={
                      props.touched.password && Boolean(props.errors.password)
                    }
                    helperText={props.touched.password && props.errors.password}
                  />
                  <Button
                    variant="contained"
                    type="submit"
                    color="primary"
                    fullWidth
                    style={{ marginTop: '16px' }}
                  >
                    {t(isLogin ? 'login.signIn' : 'login.signUp')}
                  </Button>
                  <Button
                    variant="outlined"
                    color="primary"
                    fullWidth
                    onClick={() => {
                      props.values.showEmail = !props.values.showEmail;
                      setIsLogin(!isLogin);
                    }}
                    style={{ marginTop: '16px' }}
                  >
                    {isLogin
                      ? t('login.signUp')
                      : t('login.alreadyRegisteredQuestion')}
                  </Button>
                  {!props.values.showEmail && (
                    <Button
                      variant="text"
                      color="primary"
                      fullWidth
                      onClick={() => {
                        navigate(ROUTE_RECOVER_PASSWORD);
                      }}
                      style={{ marginTop: '16px' }}
                    >
                      {t('login.forgotYourPassword')}
                    </Button>
                  )}
                </Form>
              );
            }}
          </Formik>
        </Box>
      </Container>
    </div>
  );
};

export default Login;
