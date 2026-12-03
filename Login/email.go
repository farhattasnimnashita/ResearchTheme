package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/mail"
	"strings"
	"time"
)

func (a *App) sendEmail(to, link string) error {
	if a.cfg.EmailMode == "console" {
		log.Printf("LOCAL DEVELOPMENT ONLY — account email for %s: %s", to, link)
		return nil
	}
	if a.cfg.EmailMode == "smtp" {
		return a.sendGmail(to, link)
	}
	subject, message := accountMailText(link)
	body, e := json.Marshal(map[string]any{"from": a.cfg.EmailFrom, "to": []string{to}, "subject": subject, "text": message})
	if e != nil {
		return e
	}
	req, e := http.NewRequest("POST", "https://api.resend.com/emails", bytes.NewReader(body))
	if e != nil {
		return e
	}
	req.Header.Set("Authorization", "Bearer "+a.cfg.APIKey)
	req.Header.Set("Content-Type", "application/json")
	response, e := (&http.Client{Timeout: 15 * time.Second}).Do(req)
	if e != nil {
		return errors.New("email service unavailable")
	}
	defer response.Body.Close()
	io.Copy(io.Discard, io.LimitReader(response.Body, 64<<10))
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("email service status %d", response.StatusCode)
	}
	return nil
}

// sendNotificationEmail sends non-authentication product notifications.
func (a *App) sendNotificationEmail(to, subject, message string) error {
	recipient, err := mail.ParseAddress(to)
	if err != nil || recipient.Address != to {
		return errors.New("invalid notification recipient")
	}
	if strings.ContainsAny(subject, "\r\n") {
		return errors.New("invalid notification subject")
	}

	if a.cfg.EmailMode == "console" {
		log.Printf("LOCAL DEVELOPMENT ONLY — notification email to %s: %s\n%s", to, subject, message)
		return nil
	}

	if a.cfg.EmailMode == "smtp" {
		return a.sendGmailMessage(to, subject, message)
	}

	// Supabase Auth sends account-verification and password emails, but it does
	// not send arbitrary ResearchBridge workflow notifications. In Supabase
	// mode, allow an optional SMTP or Resend notification provider.
	if a.cfg.EmailMode == "supabase" && a.cfg.SMTPUser != "" && a.cfg.SMTPPass != "" {
		return a.sendGmailMessage(to, subject, message)
	}

	if (a.cfg.EmailMode == "resend" || a.cfg.EmailMode == "supabase") &&
		a.cfg.APIKey != "" && a.cfg.EmailFrom != "" {
		body, err := json.Marshal(map[string]any{
			"from": a.cfg.EmailFrom, "to": []string{to},
			"subject": subject, "text": message,
		})
		if err != nil {
			return err
		}
		req, err := http.NewRequest("POST", "https://api.resend.com/emails", bytes.NewReader(body))
		if err != nil {
			return err
		}
		req.Header.Set("Authorization", "Bearer "+a.cfg.APIKey)
		req.Header.Set("Content-Type", "application/json")
		response, err := (&http.Client{Timeout: 15 * time.Second}).Do(req)
		if err != nil {
			return errors.New("email service unavailable")
		}
		defer response.Body.Close()
		_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 64<<10))
		if response.StatusCode < 200 || response.StatusCode >= 300 {
			return fmt.Errorf("email service status %d", response.StatusCode)
		}
		return nil
	}

	if a.cfg.EmailMode == "supabase" {
		return errors.New("Supabase Auth does not send app notifications; configure SMTP_USER/SMTP_PASS or RESEND_API_KEY with EMAIL_FROM")
	}
	return errors.New("custom notification email requires EMAIL_MODE=smtp or resend with valid credentials")
}

func accountMailText(link string) (string, string) {
	if strings.Contains(link, "/reset-password?") {
		return "Reset your ResearchBridge password", fmt.Sprintf("A password reset was requested for your ResearchBridge account.\n\nOpen this link to choose a new password:\n%s\n\nThis link expires in 30 minutes and can be used once. If you did not request this, ignore this email. Your current password is unchanged.\n", link)
	}
	return "Verify your ResearchBridge account", fmt.Sprintf("Welcome to ResearchBridge!\n\nVerify your email by opening this link, then pressing Verify email:\n%s\n\nThis link expires in 30 minutes. If you did not register, ignore this email.\n", link)
}
