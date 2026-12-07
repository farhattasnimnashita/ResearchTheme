package main

import "testing"

func TestNotificationRouteOpensRelatedTeacherSection(t *testing.T) {
	tests := []struct {
		targetType string
		kind       string
		targetID   int64
		projectID  int64
		want       string
	}{
		{targetType: "proposal", projectID: 42, want: "#proposals"},
		{targetType: "final_submission", targetID: 19, projectID: 42, want: "#projects/42/final_submission"},
		{targetType: "submission", targetID: 8, projectID: 42, want: "#projects/42/submission"},
		{targetType: "meeting", targetID: 9, projectID: 42, want: "#tools/meeting/9"},
		{targetType: "milestone", targetID: 10, projectID: 42, want: "#tools/milestone/10"},
		{targetType: "task", targetID: 11, projectID: 42, want: "#projects/42/progress"},
		{targetType: "feedback", projectID: 42, want: "#projects/42/feedback"},
		{targetType: "experiment", projectID: 42, want: "#projects/42/experiment"},
		{targetType: "request", projectID: 42, want: "#requests"},
		{targetType: "dataset-registry", projectID: 42, want: "#research-tool-reviews/dataset-registry"},
		{targetType: "research-budget", projectID: 42, want: "#research-tool-reviews/research-budget"},
		{targetType: "experiment-reproducibility", projectID: 42, want: "#research-tool-reviews/experiment-reproducibility"},
		{targetType: "supervisor_tool_review", projectID: 42, want: "#review"},
		{targetType: "ethics_review", projectID: 42, want: "#review"},
	}
	for _, tt := range tests {
		t.Run(tt.targetType, func(t *testing.T) {
			if got := notificationRoute("teacher", tt.kind, tt.targetType, tt.targetID, tt.projectID); got != tt.want {
				t.Fatalf("notificationRoute() = %q, want %q", got, tt.want)
			}
		})
	}
}
