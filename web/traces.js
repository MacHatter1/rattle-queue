globalThis.QUEUE_TRACES = {
  "crash": [
    {
      "command": "",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        101,
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C2",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "leased",
          "attempt": 1,
          "worker": 2,
          "deadline": 3
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "K1",
      "accepted": true,
      "tick": 0,
      "online": [
        false,
        true
      ],
      "ready": [
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "leased",
          "attempt": 1,
          "worker": 2,
          "deadline": 3
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "A2",
      "accepted": true,
      "tick": 0,
      "online": [
        false,
        true
      ],
      "ready": [
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "E",
      "accepted": true,
      "tick": 3,
      "online": [
        false,
        true
      ],
      "ready": [
        103,
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C2",
      "accepted": true,
      "tick": 3,
      "online": [
        false,
        true
      ],
      "ready": [
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "leased",
          "attempt": 1,
          "worker": 2,
          "deadline": 6
        }
      ]
    },
    {
      "command": "A2",
      "accepted": true,
      "tick": 3,
      "online": [
        false,
        true
      ],
      "ready": [
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C2",
      "accepted": true,
      "tick": 3,
      "online": [
        false,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 2,
          "worker": 2,
          "deadline": 6
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "S101",
      "accepted": false,
      "tick": 3,
      "online": [
        false,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 2,
          "worker": 2,
          "deadline": 6
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "A2",
      "accepted": true,
      "tick": 3,
      "online": [
        false,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "done",
          "attempt": 2,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    }
  ],
  "retry": [
    {
      "command": "",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        101,
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "F1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103,
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        103,
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "A1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        103,
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        }
      ]
    },
    {
      "command": "A1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 2,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "F1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 2,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C2",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 3,
          "worker": 2,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "F2",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "dead",
          "attempt": 3,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "S101",
      "accepted": false,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "dead",
          "attempt": 3,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    }
  ],
  "expiry": [
    {
      "command": "",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        101,
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "T",
      "accepted": true,
      "tick": 1,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "T",
      "accepted": true,
      "tick": 2,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "T",
      "accepted": true,
      "tick": 3,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103,
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "A1",
      "accepted": false,
      "tick": 3,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103,
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C2",
      "accepted": true,
      "tick": 3,
      "online": [
        true,
        true
      ],
      "ready": [
        103,
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "leased",
          "attempt": 1,
          "worker": 2,
          "deadline": 6
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 3,
      "online": [
        true,
        true
      ],
      "ready": [
        101
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "leased",
          "attempt": 1,
          "worker": 2,
          "deadline": 6
        },
        {
          "id": 103,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 6
        }
      ]
    },
    {
      "command": "E",
      "accepted": true,
      "tick": 6,
      "online": [
        true,
        true
      ],
      "ready": [
        101,
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "S101",
      "accepted": false,
      "tick": 6,
      "online": [
        true,
        true
      ],
      "ready": [
        101,
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    }
  ],
  "clean": [
    {
      "command": "",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        101,
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        102,
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C2",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        },
        {
          "id": 102,
          "phase": "leased",
          "attempt": 1,
          "worker": 2,
          "deadline": 3
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "A1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "leased",
          "attempt": 1,
          "worker": 2,
          "deadline": 3
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "A2",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [
        103
      ],
      "jobs": [
        {
          "id": 101,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "ready",
          "attempt": 0,
          "worker": 0,
          "deadline": 0
        }
      ]
    },
    {
      "command": "C1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "leased",
          "attempt": 1,
          "worker": 1,
          "deadline": 3
        }
      ]
    },
    {
      "command": "A1",
      "accepted": true,
      "tick": 0,
      "online": [
        true,
        true
      ],
      "ready": [],
      "jobs": [
        {
          "id": 101,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 102,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        },
        {
          "id": 103,
          "phase": "done",
          "attempt": 1,
          "worker": 0,
          "deadline": 0
        }
      ]
    }
  ]
};
