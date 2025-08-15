const axios = require("axios");
const path = require("path");

const buildLightUIForSSOSignInPage = ({ orgId, samlResponse, backendBaseUrl, authUrl }) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Signing you in...</title>
    <style>
        html, body {
            margin: 0 auto;
            background: rgb(248, 248, 250) !important;
            height: 100%;
            width: 100%;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            font-family: "Whitney A", "Whitney B", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Oxygen", "Ubuntu", "Cantarell", "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif;
            font-size: 16px;
        }
        html {
            box-sizing: border-box;
        }
        *, *:before, *:after {
            box-sizing: inherit;
        }
        .wrapper {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            padding-bottom: 10rem;
        }
        .center-logo-wrapper {
            margin-bottom: 1rem;
        }
        .center-logo-svg {
            width: 7.5rem;
        }
        .card {
            width: 28rem;
            -webkit-filter: drop-shadow(0px 2px 10px rgba(0, 0, 0, 0.1));
            filter: drop-shadow(0px 2px 10px rgba(0, 0, 0, 0.1));
            display: flex;
            flex-direction: column;
            align-items: center;
            padding: 1.75rem 2.5rem;
            background: white;
        }
        .card_signing-you-in-card_title,
        .card_generic-error_title,
        .card_specific-error_title {
            text-align: center;
            color: #001C3D;
            font-weight: 500;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 0.5rem;
        }
        .card_signing-you-in-card_title_icon,
        .card_generic-error_title_icon {
            font-size: 1.75rem;
        }
        .card_specific-error_title_icon {
            font-size: 1.2rem;
        }
        .card_signing-you-in-card_subtitle,
        .card_generic-error_subtitle,
        .card_specific-error_subtitle {
            text-align: center;
            color: #001C3D;
        }
        .card_specific-error_title {
            color: #AF2712;
        }
        .card_generic-error_link,
        .card_specific-error_link {
            display: flex;
            flex-direction: row;
            justify-content: center;
            align-items: center;
            padding: 8px 16px;
            width: 82%;
            height: 2.5rem;
            background: #0F2F5D;
            border-radius: 4px;
            color: #FFFFFF;
            margin: 0.75rem auto 0;
            text-decoration: none;
        }
        @media only screen and (max-device-width: 480px) {
            .center-logo-svg {
                width: 20rem;
            }
            .card {
                width: 96%;
                padding: 4rem 3rem;
            }
            .card_signing-you-in-card_title,
            .card_generic-error_title,
            .card_specific-error_title {
                font-size: 3rem;
                margin-bottom: 1rem;
            }
            .card_signing-you-in-card_title_icon,
            .card_generic-error_title_icon,
            .card_specific-error_title_icon  {
                font-size: 3rem;
            }
            .card_signing-you-in-card_subtitle,
            .card_generic-error_subtitle,
            .card_specific-error_subtitle {
                font-size: 3rem;
            }
            .card_generic-error_link,
            .card_specific-error_link {
                font-size: 3rem;
                padding: 3.5rem 3rem;
            }
        }
    </style>
</head>
<body>
    <div class="wrapper">
        <div class="center-logo-wrapper">
            <svg class="center-logo-svg" viewBox="0 0 120 37" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M19.3003 13.4249L13.4299 7.39896C15.2264 6.39422 17.2304 5.86805 19.3027 5.86805C21.3726 5.86805 23.3766 6.39422 25.1731 7.39896L19.3003 13.4249ZM27.5701 6.25642C25.1316 4.52004 22.2733 3.60049 19.3027 3.60049C16.3297 3.60049 13.4714 4.52004 11.0329 6.25642C10.7644 6.44935 10.5935 6.75252 10.5643 7.08827C10.535 7.42151 10.6521 7.75476 10.884 7.99028L17.7405 15.0285L8.48704 24.5297C7.50824 22.6855 6.99564 20.626 6.99564 18.5012C6.99564 16.3765 7.50824 14.3169 8.48704 12.4753L13.3957 17.514L14.9579 15.9104L9.0631 9.85945C8.83121 9.62142 8.50901 9.50366 8.18437 9.53122C7.85729 9.56129 7.56194 9.73668 7.37399 10.0123C5.68243 12.5154 4.78662 15.4494 4.78662 18.4987C4.78662 21.5505 5.68243 24.4871 7.37643 26.9901C7.56438 27.2658 7.85973 27.4412 8.18681 27.4712C8.21854 27.4737 8.25271 27.4762 8.28444 27.4762C8.57491 27.4762 8.85806 27.3585 9.06554 27.143L19.3027 16.6295L20.2742 17.6268L21.8364 16.0232L20.8649 15.026L27.7214 7.98778C27.9533 7.74975 28.068 7.41901 28.0412 7.08577C28.0119 6.75002 27.8386 6.44684 27.5701 6.25642Z" fill="#001C3D"/>
                <path d="M25.1731 29.6034C23.379 30.6082 21.3726 31.1343 19.3027 31.1343C17.2328 31.1343 15.2264 30.6082 13.4323 29.6034L19.3027 23.5775L25.1731 29.6034ZM31.229 10.0097C31.041 9.73412 30.7457 9.55873 30.4186 9.52866C30.094 9.5011 29.7693 9.61886 29.5399 9.85689L19.3027 20.3678L18.463 19.5059L16.9008 21.1095L17.7405 21.9714L10.884 29.0121C10.6521 29.2501 10.5349 29.5809 10.5642 29.9141C10.5935 30.2499 10.7644 30.553 11.0329 30.746C13.4714 32.4823 16.3297 33.4019 19.3003 33.4019C22.2708 33.4019 25.1316 32.4823 27.5676 30.746C27.8361 30.5555 28.007 30.2499 28.0387 29.9166C28.068 29.5809 27.9508 29.2501 27.719 29.0146L20.8624 21.9739L30.1135 12.4727C31.0923 14.3168 31.6049 16.3764 31.6049 18.5012C31.6049 20.6259 31.0923 22.683 30.1159 24.5271L25.1023 19.3806L23.5401 20.9842L29.5399 27.1429C29.7474 27.3584 30.0305 27.4762 30.321 27.4762C30.3527 27.4762 30.3869 27.4762 30.4186 27.4712C30.7457 27.4411 31.041 27.2657 31.2265 26.9876C32.9205 24.4845 33.8139 21.5505 33.8139 18.5012C33.8188 15.4494 32.923 12.5128 31.229 10.0097Z" fill="#001C3D"/>
                <path d="M45.2692 23.2643C43.0065 23.2643 41.542 21.4102 41.542 19.1151V19.0624C41.542 16.845 43.0334 14.9909 45.1179 14.9909C46.5678 14.9909 47.4978 15.6423 48.4131 16.6345L50.8028 14.0237C49.4798 12.5103 47.8029 11.5707 45.1594 11.5707C40.8365 11.5707 37.761 14.9909 37.761 19.1151V19.1677C37.761 23.3169 40.8609 26.6594 45.1057 26.6594C47.903 26.6594 49.5018 25.5644 50.8736 23.9984L48.606 21.6758C47.6174 22.6379 46.6435 23.2643 45.2692 23.2643Z" fill="#001C3D"/>
                <path d="M58.4988 14.7027C60.1025 14.7027 61.1301 15.8127 61.5012 17.4037H55.4331C55.8553 15.8127 56.9391 14.7027 58.4988 14.7027ZM58.5232 11.5707C54.4298 11.5707 51.5813 14.9633 51.5813 19.1151V19.1677C51.5813 23.6051 54.6837 26.6594 58.904 26.6594C61.4719 26.6594 63.3294 25.6421 64.6499 23.9709L62.4385 21.9614C61.3181 23.0313 60.3271 23.4773 58.9284 23.4773C57.0733 23.4773 55.7504 22.4876 55.3671 20.4806H65.309C65.3334 20.0797 65.3724 19.744 65.3724 19.4308C65.3749 15.3091 63.2025 11.5707 58.5232 11.5707Z" fill="#001C3D"/>
                <path d="M98.3662 14.7027C99.9724 14.7027 100.998 15.8127 101.371 17.4037H95.3029C95.7252 15.8127 96.8089 14.7027 98.3662 14.7027ZM98.3443 11.5707C94.2509 11.5707 91.3511 14.9633 91.3511 19.1151V19.1677C91.3511 23.6051 94.5023 26.6594 98.7251 26.6594C101.293 26.6594 103.199 25.6421 104.522 23.9709L102.311 21.9614C101.193 23.0313 100.202 23.4773 98.8007 23.4773C96.9456 23.4773 95.6227 22.4876 95.2394 20.4806H105.181C105.206 20.0797 105.22 19.744 105.22 19.4308C105.22 15.3091 103.021 11.5707 98.3443 11.5707Z" fill="#001C3D"/>
                <path d="M110.649 13.8558V11.7812H106.736V26.3712H110.649V20.9416C110.649 17.4187 112.306 15.6648 115.003 15.6648H115.213V11.5732C112.865 11.468 111.301 12.5354 110.649 13.8558Z" fill="#001C3D"/>
                <path d="M88.6442 23.0965C87.7118 23.0914 87.0894 22.8183 86.7159 22.3673C86.3986 21.9765 86.2668 21.4378 86.2668 20.5433V14.8606H90.3089V11.7837H86.2668V8.83716H82.4858V20.0722C82.4858 22.1318 82.7983 23.4197 83.5183 24.4094C84.4703 25.7298 86.135 26.5166 88.405 26.5316C89.1324 26.5366 90.2674 26.4239 90.763 26.2485L90.1942 22.9586C89.933 23.0163 89.1959 23.1015 88.6442 23.0965Z" fill="#001C3D"/>
                <path d="M74.9141 11.5031C72.854 11.5031 71.7922 12.563 70.8793 13.7907V11.7837H66.9666V26.3738H70.8793V18.3058C70.8793 16.5268 72.2755 15.0811 74.0086 15.0811C75.7441 15.0811 77.1378 16.5243 77.1378 18.3058V26.3738H81.0506V16.9052C81.0506 13.5652 78.4339 11.5031 74.9141 11.5031Z" fill="#001C3D"/>
            </svg>
        </div>
        <div class="card">
            <div class="card_signing-you-in">
                <div class="card_signing-you-in-card_title">
                    <span class="card_signing-you-in-card_title_icon" style="margin-right: 0.4rem;">🚎</span> Hang tight!
                </div>
                <div class="card_signing-you-in-card_subtitle">
                    We are signing you into your organization.
                </div>
            </div>
            <div class="card_generic-error" style="display: none">
                <div class="card_generic-error_title">
                    <span class="card_generic-error_title_icon" style="margin-right: 0.4rem;">🫢</span> Something isn’t working right
                </div>
                <div class="card_generic-error_subtitle">
                    Please try again or contact support@getcenter.com
                </div>
                <a class="card_generic-error_link" href="/login">
                    Return to sign in page
                </a>
            </div>
            <div class="card_specific-error" style="display: none">
                <div class="card_specific-error_title">
                    <span class="card_specific-error_title_icon" style="margin-right: 0.4rem;">❌</span> Error signing in
                </div>
                <div class="card_specific-error_subtitle">
                    Please try again or contact support@getcenter.com
                </div>
                <a class="card_specific-error_link" href="/login">
                    Return to sign in page
                </a>
            </div>
        </div>
    </div>
    <script>
      (function () {
        var ERROR_TYPES = {
            GENERIC: 'generic',
            SPECIFIC: 'specific',
        };

        function displayError (errorType, errorMessage) {
          document.querySelector('.card_signing-you-in').style.display = 'none';
          if (errorType === ERROR_TYPES.GENERIC) {
            document.querySelector('.card_generic-error').style.display = 'block';
          } else if (errorType === ERROR_TYPES.SPECIFIC) {
            document.querySelector('.card_specific-error').style.display = 'block';
            document.querySelector('.card_specific-error_subtitle').innerText = errorMessage;
          }
        }

        if (!window.fetch || !window.Promise) {
          displayError(ERROR_TYPES.SPECIFIC, 'This browser is not supported. Please use a modern browser.');
          return;
        }
        
        var isSafariOrMobileBrowser = false;
        if (
          navigator.userAgent &&
          (navigator.userAgent.includes('iPhone') ||
            navigator.userAgent.includes('Mobile') ||
            navigator.userAgent.includes('Safari')) &&
          !navigator.userAgent.includes('Chrome')
        ) {
          isSafariOrMobileBrowser = true;
        } else if (navigator.maxTouchPoints && navigator.maxTouchPoints > 1) {
          isSafariOrMobileBrowser = true;
        }
        
        function isSupported (name) {
          var TEST_KEY = '__test'
          try {
            var storage = window[name]
            storage.setItem(TEST_KEY, '1')
            storage.removeItem(TEST_KEY)
            return true
          } catch (e) {
            return false
          }
        }
        
        var storage;
        
        if (isSafariOrMobileBrowser) {
          storage = window.localStorage;
        } else if (isSupported('sessionStorage')) {
          storage = window.sessionStorage;
        } else if (isSupported('localStorage')) {
          storage = window.localStorage;
        } else {
          displayError(ERROR_TYPES.SPECIFIC, 'This browser is not supported. Please use a modern browser.');
          return;
        }
        
        String.prototype.padStart = String.prototype.padStart ? String.prototype.padStart : function (targetLength, padString) {
          targetLength = targetLength >> 0; //floor if number or convert non-number to 0;
          padString = String(typeof padString !== 'undefined' ? padString : ' ');
          if (this.length > targetLength) {
            return String(this);
          } else {
            targetLength = targetLength - this.length;
            if (targetLength > padString.length) {
              padString += padString.repeat(targetLength / padString.length);
            }
            return padString.slice(0, targetLength) + String(this);
          }
        };
        
        function getLocalISOString(date) {
          var offset = date.getTimezoneOffset()
          var offsetAbs = Math.abs(offset)
          var isoString = new Date(date.getTime() - offset * 60 * 1000).toISOString()
          return isoString.slice(0, -1) + (offset > 0 ? '-' : '+') + String(Math.floor(offsetAbs / 60)).padStart(2, '0') + ':' + String(offsetAbs % 60).padStart(2, '0');
        }

        function postForm(path, params, _method) {
            var method = _method || 'post';

            var form = document.createElement('form');
            form.setAttribute('method', method);
            form.setAttribute('action', path);

            for (var key in params) {
                if (params.hasOwnProperty(key)) {
                    var hiddenField = document.createElement('input');
                    hiddenField.setAttribute('type', 'hidden');
                    hiddenField.setAttribute('name', key);
                    hiddenField.setAttribute('value', params[key]);

                    form.appendChild(hiddenField);
                }
            }

            document.body.appendChild(form);
            form.submit();
        }

        fetch('https://cors.centercard.com/${backendBaseUrl}/oauth/v3.0/saml/sso/assert/${orgId}', {
          method: 'POST',
          body: new URLSearchParams(atob('${samlResponse}'))
        })
          .then(function(response) {
            return response.text();
          })
          .then(function(response) {
            var data = response;
            if (data.startsWith('"') && data.endsWith('"')) {
              data = data.slice(1, -1);
            }
            try {
              data = JSON.parse(data);
            } catch (e) {
              displayError(ERROR_TYPES.SPECIFIC, data);
              return;
            }
            if (data.frontegg === true) {
                postForm('${authUrl}/auth/saml/callback', {SAMLResponse: data.SAMLResponse, RelayState: data.RelayState});
            } else {
              var now = new Date();
              data.token.expires_on = getLocalISOString(new Date(
                Date.UTC(now.getUTCFullYear(), now.getUTCMonth(),
                  now.getUTCDate(), now.getUTCHours(),
                  now.getUTCMinutes(), now.getUTCSeconds() + data.token.expires_in)
              ));
              storage.setItem('auth', JSON.stringify(data.token));
              storage.setItem('wasUserSignedInWithSSO', 'true');
              storage.setItem('shouldRunSSOSetAuth', 'true');
              window.open('/login?sso=success', '_self');
            }
          })
          .catch(function (error) {
            displayError(ERROR_TYPES.GENERIC, null);
          });
      })();
    </script>
</body>
</html>
`;
};

const handler = async ({ event, context, callback, backendBaseUrl, authUrl }) => {
  const request = event.Records[0].cf.request;
  const { uri, body: { data } } = request;

  // Block access to frontend source maps
  const sourceMapRegex = /\.js\.map$/;
  if (sourceMapRegex.test(uri)) {
    const response = {
      status: "404",
      statusDescription: "Not Found",
    };
    callback(null, response);
    return;
  }

  if (!request.uri.startsWith("/sso")) {
    // do not process if this is not a sso request
    callback(null, request);
    return;
  }

  if (request.uri.startsWith("/sso/metadata")) {
    const orgId = path.parse(request.uri).base.replace(".html", "");

    let response;
    try {
      const spMetadata = await axios.get(
        `${backendBaseUrl}/oauth/v3.0/saml/sso/spmetadata/${orgId}`,
      );

      response = {
        status: "200",
        statusDescription: "OK",
        body: spMetadata.data,
      };
    } catch (err) {
      if (err.response) {
        response = {
          status: err.response.status,
          statusDescription: err.response.statusText,
          body: err.response.data,
        };
      } else {
        response = {
          status: "500",
          statusDescription: "Internal Server Error",
          body: "Internal Server Error",
        };
      }
    }

    callback(null, response);
    return;
  }

  if (request.uri.startsWith("/sso/signin")) {
    const orgId = path.parse(request.uri).base.replace(".html", "");
    const response = {
      status: "200",
      statusDescription: "OK",
      body: buildLightUIForSSOSignInPage({ orgId, samlResponse: request.body.data, backendBaseUrl, authUrl }),
    };
    callback(null, response);
    return;
  }

  const response = {
    status: "404",
    statusDescription: "Not Found",
  };
  callback(null, response);
};

exports.stageHandler = async (event, context, callback) => {
  const backendBaseUrl = "https://stage2-api.centercard.com";
  const authUrl = "https://auth.center.sh";

  return await handler({ event, context, callback, backendBaseUrl, authUrl });
};

exports.prodHandler = async (event, context, callback) => {
  const backendBaseUrl = "https://api.centercard.com";
  const authUrl = "https://auth.app-center.com";

  return await handler({ event, context, callback, backendBaseUrl, authUrl });
};
