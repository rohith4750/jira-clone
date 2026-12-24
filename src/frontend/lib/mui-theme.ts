"use client";

import { createTheme, type Theme } from "@mui/material/styles";

/**
 * Official Pycube Material UI Theme (mirrored from ds-hf-web-app design tokens)
 * Primary: Clinical Blue (#1a6fbe) · Accent: Teal (#0e9cb0) · Ink: Navy (#0a2540)
 */
export function createPycubeMuiTheme(mode: "light" | "dark"): Theme {
  const isDark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? "#6face0" : "#1a6fbe",
        light: isDark ? "#a5cbec" : "#3d8ad1",
        dark: isDark ? "#3d8ad1" : "#0e5aa0",
        contrastText: isDark ? "#0a2540" : "#ffffff",
      },
      secondary: {
        main: isDark ? "#54cedc" : "#0e9cb0",
        light: "#8fe2ea",
        dark: "#0b7e8f",
        contrastText: isDark ? "#0a2540" : "#ffffff",
      },
      success: {
        main: "#1f9d6b",
        light: "#c2ead5",
        dark: "#0f6243",
      },
      warning: {
        main: "#e0a106",
        light: "#f7e2b0",
        dark: "#8a6104",
      },
      error: {
        main: "#d64545",
        light: "#f7cccc",
        dark: "#8f2828",
      },
      info: {
        main: isDark ? "#6face0" : "#1a6fbe",
        light: "#cfe3f6",
        dark: "#0b4880",
      },
      background: {
        default: isDark ? "#0e1726" : "#f6f8fb",
        paper: isDark ? "#0e2a47" : "#ffffff",
      },
      text: {
        primary: isDark ? "#f6f8fb" : "#0a2540",
        secondary: isDark ? "#97a4b6" : "#66758c",
      },
      divider: isDark ? "#143456" : "#e1e7ef",
    },
    shape: {
      borderRadius: 8,
    },
    typography: {
      fontFamily: "var(--font-sans)",
      h1: { fontWeight: 700, letterSpacing: "-0.01em" },
      h2: { fontWeight: 700, letterSpacing: "-0.005em" },
      h3: { fontWeight: 700, letterSpacing: "-0.005em" },
      h4: { fontWeight: 700 },
      h5: { fontWeight: 600 },
      h6: { fontWeight: 600 },
      button: {
        textTransform: "none",
        fontWeight: 600,
        letterSpacing: "0.005em",
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: isDark ? "#0e1726" : "#f6f8fb",
            color: isDark ? "#f6f8fb" : "#0a2540",
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 8,
            height: 36,
            minHeight: 36,
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 0,
            paddingBottom: 0,
            fontSize: "0.8125rem",
            lineHeight: 1,
            whiteSpace: "nowrap",
            transition: "all 150ms cubic-bezier(0.2, 0, 0.2, 1)",
          },
          sizeSmall: {
            height: 36,
            minHeight: 36,
            paddingLeft: 12,
            paddingRight: 12,
            fontSize: "0.78rem",
          },
          sizeLarge: {
            height: 36,
            minHeight: 36,
            paddingLeft: 18,
            paddingRight: 18,
            fontSize: "0.8125rem",
          },
          contained: {
            "&.MuiButton-colorPrimary:hover": {
              boxShadow: isDark
                ? "0 6px 16px rgba(111, 172, 224, 0.25)"
                : "0 8px 20px rgba(26, 111, 190, 0.28)",
            },
          },
          outlined: {
            borderColor: isDark ? "#344050" : "#cbd4e0",
            "&:hover": {
              borderColor: isDark ? "#6face0" : "#1a6fbe",
              backgroundColor: isDark ? "rgba(111, 172, 224, 0.08)" : "#eaf3fb",
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
          outlined: {
            borderColor: isDark ? "#143456" : "#e1e7ef",
          },
        },
      },
      MuiCard: {
        defaultProps: {
          variant: "outlined",
        },
        styleOverrides: {
          root: {
            borderRadius: 12,
            borderColor: isDark ? "#143456" : "#e1e7ef",
            boxShadow: isDark
              ? "0 1px 3px rgba(0,0,0,0.4)"
              : "0 1px 2px rgba(10,37,64,0.05), 0 4px 16px -4px rgba(10,37,64,0.07)",
            transition: "box-shadow 180ms ease, border-color 180ms ease",
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            backgroundColor: isDark ? "#0e2a47" : "#ffffff",
            fontSize: "0.8125rem",
            height: 36,
            minHeight: 36,
            boxSizing: "border-box",
            "&.MuiInputBase-multiline": {
              height: "auto",
              minHeight: "unset",
              padding: "8px 10px",
            },
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: isDark ? "#344050" : "#cbd4e0",
            },
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: isDark ? "#6face0" : "#3d8ad1",
            },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderWidth: "1px",
              borderColor: isDark ? "#6face0" : "#3d8ad1",
            },
          },
          input: {
            height: 36,
            boxSizing: "border-box",
            padding: "0 10px",
            fontSize: "0.8125rem",
            "&.MuiInputBase-inputSizeSmall": {
              height: 36,
              padding: "0 10px",
            },
            "&.MuiInputBase-inputMultiline": {
              height: "auto",
              padding: 0,
              lineHeight: 1.5,
            },
          },
          multiline: {
            padding: "8px 10px",
          },
        },
      },
      // As high as the other fields, until the chosen items need another row
      MuiAutocomplete: {
        styleOverrides: {
          root: {
            "& .MuiOutlinedInput-root.MuiInputBase-sizeSmall": {
              height: "auto",
              paddingTop: 4,
              paddingBottom: 4,
              "& .MuiAutocomplete-input": { height: 28 },
            },
          },
          listbox: { fontSize: "0.82rem" },
        },
      },
      MuiInputLabel: {
        defaultProps: {
          shrink: true,
        },
        styleOverrides: {
          root: {
            fontSize: "0.82rem",
            fontWeight: 600,
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          slotProps: {
            inputLabel: { shrink: true },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 14,
            border: `1px solid ${isDark ? "#143456" : "#e1e7ef"}`,
            boxShadow: isDark
              ? "0 24px 56px rgba(0,0,0,0.65)"
              : "0 24px 56px rgba(10,37,64,0.18)",
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: {
            backgroundColor: "rgba(10, 37, 64, 0.45)",
            backdropFilter: "none",
            "&.MuiBackdrop-invisible": {
              backgroundColor: "transparent",
              backdropFilter: "none",
            },
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundImage: "none",
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 600,
            borderRadius: 8,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 600,
            fontSize: "0.8rem",
            minHeight: 42,
            paddingTop: 8,
            paddingBottom: 8,
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: {
            minHeight: 42,
          },
          indicator: {
            height: 2.5,
            borderRadius: 99,
          },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? "#112b46" : "#eef2f7",
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: isDark ? "#143456" : "#e1e7ef",
          },
          head: {
            fontWeight: 700,
            fontSize: "0.7rem",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: isDark ? "#97a4b6" : "#66758c",
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: "#0a2540",
            fontSize: "0.72rem",
            fontWeight: 500,
            borderRadius: 8,
            padding: "5px 10px",
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            backgroundColor: isDark ? "#143456" : "#eef2f7",
          },
          bar: {
            borderRadius: 999,
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            fontSize: "0.8125rem",
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            marginTop: 6,
            borderRadius: 8,
            border: `1px solid ${isDark ? "#143456" : "#e1e7ef"}`,
            boxShadow: isDark
              ? "0 12px 28px rgba(0, 0, 0, 0.55)"
              : "0 12px 28px rgba(10, 37, 64, 0.14), 0 4px 10px rgba(10, 37, 64, 0.06)",
            maxHeight: 320,
          },
          list: {
            padding: 6,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: 7,
            fontSize: "0.82rem",
            padding: "7px 10px",
            marginBottom: 2,
            gap: 8,
            "&:last-of-type": {
              marginBottom: 0,
            },
            "&:hover": {
              backgroundColor: isDark ? "rgba(111, 172, 224, 0.12)" : "#eef2f7",
            },
            "&.Mui-selected": {
              backgroundColor: isDark ? "rgba(111, 172, 224, 0.2)" : "#eaf3fb",
              color: isDark ? "#cfe3f6" : "#0e5aa0",
              fontWeight: 600,
              "&:hover": {
                backgroundColor: isDark ? "rgba(111, 172, 224, 0.26)" : "#cfe3f6",
              },
            },
          },
        },
      },
      MuiSelect: {
        styleOverrides: {
          select: {
            display: "flex",
            alignItems: "center",
            gap: 6,
            height: 36,
            minHeight: "36px !important",
            boxSizing: "border-box",
            paddingTop: 0,
            paddingBottom: 0,
            paddingLeft: 10,
            paddingRight: "32px !important",
            fontSize: "0.8125rem",
          },
        },
      },
    },
  });
}
